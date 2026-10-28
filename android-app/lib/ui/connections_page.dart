import 'package:flutter/material.dart';
import '../core/models.dart';
import '../state/app_controller.dart';
import 'connection_form.dart';
import 'shared.dart';

class ConnectionsPage extends StatelessWidget {
  const ConnectionsPage({
    required this.app,
    required this.onConnected,
    super.key,
  });
  final AppController app;
  final VoidCallback onConnected;
  Future<void> edit(BuildContext context, [Profile? p]) =>
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => ConnectionForm(
            profile: p,
            onSave: app.saveProfile,
            transport: app.transport,
          ),
        ),
      );
  @override
  Widget build(BuildContext context) {
    if (app.prefs.profiles.isEmpty) {
      return EmptyState(
        title: 'Collega NocoDB',
        description:
            'Aggiungi l’indirizzo del server e il tuo token API. I database restano sul server.',
        action: FilledButton.icon(
          onPressed: () => edit(context),
          icon: const Icon(Icons.add),
          label: const Text('Aggiungi connessione'),
        ),
      );
    }
    return Column(
      children: [
        if (app.loading) const LinearProgressIndicator(minHeight: 2),
        if (app.error != null) Notice(app.error!),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: app.prefs.profiles.length + 1,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (context, i) {
              if (i == app.prefs.profiles.length) {
                return Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: OutlinedButton.icon(
                    onPressed: () => edit(context),
                    icon: const Icon(Icons.add),
                    label: const Text('Nuova connessione'),
                  ),
                );
              }
              final p = app.prefs.profiles[i], active = app.active?.id == p.id;
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            Icons.storage_rounded,
                            color: Theme.of(context).colorScheme.primary,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              p.name,
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                          ),
                          if (active)
                            const Icon(Icons.check_circle_outline, size: 18),
                          PopupMenuButton<String>(
                            tooltip: 'Azioni connessione',
                            onSelected: (action) async {
                              try {
                                if (action == 'edit') {
                                  await edit(context, p);
                                } else if (action == 'duplicate') {
                                  await app.duplicateProfile(p);
                                } else if (action == 'delete') {
                                  if (await confirm(
                                    context,
                                    'Eliminare ${p.name}?',
                                    'Rimuove solo il profilo da questo telefono. I dati NocoDB rimangono sul server.',
                                    action: 'Elimina',
                                  )) {
                                    await app.deleteProfile(p.id);
                                  }
                                } else if (action == 'disconnect') {
                                  app.disconnect();
                                }
                              } catch (e) {
                                if (context.mounted) {
                                  message(context, '$e', error: true);
                                }
                              }
                            },
                            itemBuilder: (_) => [
                              const PopupMenuItem(
                                value: 'edit',
                                child: Text('Modifica'),
                              ),
                              const PopupMenuItem(
                                value: 'duplicate',
                                child: Text('Duplica'),
                              ),
                              if (active)
                                const PopupMenuItem(
                                  value: 'disconnect',
                                  child: Text('Disconnetti'),
                                ),
                              const PopupMenuItem(
                                value: 'delete',
                                child: Text('Elimina profilo'),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        p.url,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 14,
                        runSpacing: 8,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                p.isHttp ? Icons.lock_open : Icons.lock_outline,
                                size: 14,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                p.isHttp
                                    ? 'HTTP · non cifrata'
                                    : 'HTTPS · cifrata',
                                style: const TextStyle(fontSize: 11),
                              ),
                            ],
                          ),
                          Text(
                            p.version == ApiVersion.auto
                                ? 'API automatica'
                                : 'API ${p.version.name}',
                            style: const TextStyle(fontSize: 11),
                          ),
                          if (p.readOnly)
                            const Text(
                              'Sola lettura',
                              style: TextStyle(fontSize: 11),
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Align(
                        alignment: Alignment.centerRight,
                        child: FilledButton.tonalIcon(
                          onPressed: app.loading || app.writing
                              ? null
                              : () async {
                                  await app.connect(p);
                                  if (context.mounted &&
                                      app.active?.id == p.id) {
                                    onConnected();
                                  }
                                },
                          icon: const Icon(Icons.arrow_forward, size: 18),
                          label: Text(active ? 'Apri dati' : 'Connetti'),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
