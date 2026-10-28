import 'package:flutter/material.dart';
import '../state/app_controller.dart';
import 'shared.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage(this.app, {super.key});
  final AppController app;
  Future<void> change(BuildContext context, Future<void> Function() run) async {
    try {
      await run();
    } catch (e) {
      if (context.mounted) message(context, '$e', error: true);
    }
  }

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(20),
    children: [
      Text('Aspetto', style: Theme.of(context).textTheme.titleSmall),
      const SizedBox(height: 16),
      DropdownButtonFormField<String>(
        isExpanded: true,
        initialValue: app.prefs.theme,
        decoration: const InputDecoration(labelText: 'Tema'),
        items: const [
          DropdownMenuItem(value: 'system', child: Text('Segui il sistema')),
          DropdownMenuItem(value: 'light', child: Text('Chiaro')),
          DropdownMenuItem(value: 'dark', child: Text('Scuro')),
        ],
        onChanged: (v) => change(context, () => app.settings(theme: v)),
      ),
      const SizedBox(height: 28),
      Text('Dati', style: Theme.of(context).textTheme.titleSmall),
      const SizedBox(height: 16),
      DropdownButtonFormField<int>(
        isExpanded: true,
        initialValue: app.prefs.pageSize,
        decoration: const InputDecoration(labelText: 'Record per pagina'),
        items: [
          10,
          25,
          50,
          100,
        ].map((n) => DropdownMenuItem(value: n, child: Text('$n'))).toList(),
        onChanged: (v) => change(context, () => app.settings(pageSize: v)),
      ),
      const SizedBox(height: 16),
      DropdownButtonFormField<String>(
        isExpanded: true,
        key: ValueKey(app.prefs.defaultId),
        initialValue: app.prefs.defaultId,
        decoration: const InputDecoration(labelText: 'Connessione predefinita'),
        items: [
          const DropdownMenuItem(value: '', child: Text('Nessuna')),
          for (final p in app.prefs.profiles)
            DropdownMenuItem(value: p.id, child: Text(p.name)),
        ],
        onChanged: (v) => change(context, () => app.settings(defaultId: v)),
      ),
      const SizedBox(height: 28),
      const Divider(),
      const ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Icon(Icons.lock_outline),
        title: Text('Token protetti sul dispositivo'),
        subtitle: Text(
          'Memoria cifrata Android. Nessun account Manager richiesto.',
        ),
      ),
      const ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Icon(Icons.dns_outlined),
        title: Text('Database sul tuo server'),
        subtitle: Text(
          'L’app comunica direttamente con NocoDB. I record non sono salvati in un database locale.',
        ),
      ),
      const ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Icon(Icons.info_outline),
        title: Text('NocoDB Manager'),
        subtitle: Text(
          'Android · versione 0.1.0\nAPI v2 / v3 · Interfaccia italiana',
        ),
      ),
      if (app.active != null)
        TextButton.icon(
          onPressed: app.writing
              ? null
              : () => change(context, () async {
                  app.disconnect();
                  message(context, 'Connessione chiusa.');
                }),
          icon: const Icon(Icons.link_off),
          label: const Text('Disconnetti'),
        ),
    ],
  );
}
