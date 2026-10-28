import 'package:flutter/material.dart';
import '../core/models.dart';
import '../data/nocodb_client.dart';
import '../data/transport.dart';
import 'shared.dart';

class ConnectionForm extends StatefulWidget {
  const ConnectionForm({
    this.profile,
    required this.onSave,
    this.transport = const HttpTransport(),
    super.key,
  });
  final Profile? profile;
  final Future<void> Function(Profile) onSave;
  final Transport transport;
  @override
  State<ConnectionForm> createState() => _ConnectionFormState();
}

class _ConnectionFormState extends State<ConnectionForm> {
  late final TextEditingController name, url, token, base, timeout, retries;
  late ApiVersion version;
  late bool allowHttp, readOnly;
  bool busy = false, obscure = true, dirty = false;
  String? error;
  @override
  void initState() {
    super.initState();
    final p = widget.profile;
    name = TextEditingController(text: p?.name ?? '');
    url = TextEditingController(text: p?.url ?? '');
    token = TextEditingController();
    base = TextEditingController(text: p?.baseId ?? '');
    timeout = TextEditingController(text: '${p?.timeoutSeconds ?? 15}');
    retries = TextEditingController(text: '${p?.retries ?? 2}');
    version = p?.version ?? ApiVersion.auto;
    allowHttp = p?.allowHttp ?? false;
    readOnly = p?.readOnly ?? false;
    for (final c in [name, url, token, base, timeout, retries]) {
      c.addListener(() {
        if (!dirty && mounted) setState(() => dirty = true);
      });
    }
  }

  @override
  void dispose() {
    for (final c in [name, url, token, base, timeout, retries]) {
      c.dispose();
    }
    super.dispose();
  }

  Profile draft() {
    final p = Profile(
      id:
          widget.profile?.id ??
          DateTime.now().microsecondsSinceEpoch.toString(),
      name: name.text.trim(),
      url: url.text.trim().replaceFirst(RegExp(r'/$'), ''),
      token: token.text.isEmpty
          ? widget.profile?.token ?? ''
          : token.text.trim(),
      version: version,
      allowHttp: allowHttp,
      readOnly: readOnly,
      baseId: base.text.trim(),
      timeoutSeconds: int.tryParse(timeout.text) ?? 0,
      retries: int.tryParse(retries.text) ?? -1,
    );
    p.validate();
    return p;
  }

  Future<void> run(bool test) async {
    FocusScope.of(context).unfocus();
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final p = draft();
      if (test) {
        final v = await NocoClient(p, transport: widget.transport).test();
        if (mounted) message(context, 'Connessione riuscita · API ${v.name}');
      } else {
        await widget.onSave(p);
        dirty = false;
        if (mounted) Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> close() async {
    if (busy) return;
    if (dirty &&
        !await confirm(
          context,
          'Uscire dalla configurazione?',
          'Le modifiche non salvate andranno perse.',
          action: 'Esci',
        )) {
      return;
    }
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !busy && !dirty,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) close();
    },
    child: Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: busy ? null : close,
          icon: const Icon(Icons.close),
          tooltip: 'Chiudi',
        ),
        title: Text(
          widget.profile == null ? 'Nuova connessione' : 'Modifica connessione',
        ),
      ),
      body: AbsorbPointer(
        absorbing: busy,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
          children: [
            const Text(
              'Collega direttamente il telefono alla tua istanza NocoDB.',
            ),
            const SizedBox(height: 24),
            TextField(
              controller: name,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'Nome',
                hintText: 'NocoDB ufficio',
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: url,
              keyboardType: TextInputType.url,
              autocorrect: false,
              decoration: const InputDecoration(
                labelText: 'URL NocoDB',
                hintText: 'https://nocodb.example.com',
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: token,
              obscureText: obscure,
              autocorrect: false,
              enableSuggestions: false,
              decoration: InputDecoration(
                labelText: 'API Token',
                hintText: widget.profile == null
                    ? 'Token NocoDB'
                    : 'Vuoto per mantenere il token salvato',
                suffixIcon: IconButton(
                  onPressed: () => setState(() => obscure = !obscure),
                  icon: Icon(
                    obscure
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                  ),
                  tooltip: obscure ? 'Mostra token' : 'Nascondi token',
                ),
              ),
            ),
            const SizedBox(height: 12),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Consenti connessioni HTTP non sicure',
                style: TextStyle(fontSize: 14),
              ),
              value: allowHttp,
              controlAffinity: ListTileControlAffinity.leading,
              onChanged: (v) => setState(() {
                allowHttp = v ?? false;
                dirty = true;
              }),
            ),
            if (allowHttp) const Notice(httpWarning, warning: true),
            SwitchListTile.adaptive(
              contentPadding: EdgeInsets.zero,
              title: const Text('Sola lettura'),
              subtitle: const Text(
                'Impedisce tutte le scritture da questa app.',
              ),
              value: readOnly,
              onChanged: (v) => setState(() {
                readOnly = v;
                dirty = true;
              }),
            ),
            const Divider(height: 32),
            DropdownButtonFormField<ApiVersion>(
              isExpanded: true,
              initialValue: version,
              decoration: const InputDecoration(labelText: 'Versione API'),
              items: ApiVersion.values
                  .map(
                    (v) => DropdownMenuItem(
                      value: v,
                      child: Text(
                        v == ApiVersion.auto
                            ? 'Rilevamento automatico'
                            : v.name,
                      ),
                    ),
                  )
                  .toList(),
              onChanged: (v) => setState(() {
                version = v!;
                dirty = true;
              }),
            ),
            const SizedBox(height: 16),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Opzioni di connessione'),
              children: [
                const SizedBox(height: 8),
                TextField(
                  controller: base,
                  autocorrect: false,
                  decoration: const InputDecoration(
                    labelText: 'Base ID preferita (opzionale)',
                    helperText: 'Utile con token limitati a una base.',
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: timeout,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Timeout · secondi',
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextField(
                        controller: retries,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Tentativi lettura',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
              ],
            ),
            if (error != null) Notice(error!),
            const SizedBox(height: 24),
            OutlinedButton.icon(
              onPressed: () => run(true),
              icon: busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.wifi_tethering),
              label: const Text('Testa connessione'),
            ),
            const SizedBox(height: 10),
            FilledButton.icon(
              onPressed: () => run(false),
              icon: const Icon(Icons.check),
              label: Text(busy ? 'Operazione in corso…' : 'Salva connessione'),
            ),
            const SizedBox(height: 20),
            Text(
              'Il token viene cifrato sul dispositivo. Non serve un server Manager.',
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    ),
  );
}
