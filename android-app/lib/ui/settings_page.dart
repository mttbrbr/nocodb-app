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
      Text('Appearance', style: Theme.of(context).textTheme.titleSmall),
      const SizedBox(height: 16),
      DropdownButtonFormField<String>(
        isExpanded: true,
        initialValue: app.prefs.theme,
        decoration: const InputDecoration(labelText: 'Theme'),
        items: const [
          DropdownMenuItem(value: 'system', child: Text('Follow system')),
          DropdownMenuItem(value: 'light', child: Text('Light')),
          DropdownMenuItem(value: 'dark', child: Text('Dark')),
        ],
        onChanged: (v) => change(context, () => app.settings(theme: v)),
      ),
      const SizedBox(height: 28),
      Text('Data', style: Theme.of(context).textTheme.titleSmall),
      const SizedBox(height: 16),
      DropdownButtonFormField<int>(
        isExpanded: true,
        initialValue: app.prefs.pageSize,
        decoration: const InputDecoration(labelText: 'Records per page'),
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
        decoration: const InputDecoration(labelText: 'Default connection'),
        items: [
          const DropdownMenuItem(value: '', child: Text('None')),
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
        title: Text('Tokens protected on the device'),
        subtitle: Text(
          'Android encrypted storage. No Manager account required.',
        ),
      ),
      const ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Icon(Icons.dns_outlined),
        title: Text('Databases on your server'),
        subtitle: Text(
          'The app talks directly to NocoDB. Records are not saved in a local database.',
        ),
      ),
      const ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Icon(Icons.info_outline),
        title: Text('NocoDB Manager'),
        subtitle: Text('Android · version 0.1.0\nAPI v2 / v3'),
      ),
      if (app.active != null)
        TextButton.icon(
          onPressed: app.writing
              ? null
              : () => change(context, () async {
                  app.disconnect();
                  message(context, 'Connection closed.');
                }),
          icon: const Icon(Icons.link_off),
          label: const Text('Disconnect'),
        ),
    ],
  );
}
