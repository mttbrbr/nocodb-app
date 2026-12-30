import 'package:flutter/material.dart' hide DataRow;
import 'package:flutter/material.dart' as material show DataRow;
import 'package:flutter/services.dart';
import '../core/models.dart';
import '../state/app_controller.dart';
import 'query_editor.dart';
import 'record_editor.dart';
import 'shared.dart';

class DataPage extends StatefulWidget {
  const DataPage({required this.app, required this.onConnections, super.key});
  final AppController app;
  final VoidCallback onConnections;
  @override
  State<DataPage> createState() => _DataPageState();
}

class _DataPageState extends State<DataPage> {
  String listSearch = '';
  bool grid = false;
  final recordSearch = TextEditingController();
  AppController get app => widget.app;
  @override
  void dispose() {
    recordSearch.dispose();
    super.dispose();
  }

  void open([DataRow? row]) => Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => RecordEditor(app: app, row: row),
    ),
  );
  String title(DataRow row) {
    final field = app.table!.fields
        .where((f) => f.type == 'SingleLineText' && !f.readOnly)
        .firstOrNull;
    final value = field == null ? row.id : row.fields[field.title];
    return display(value).isEmpty ? 'Record #${row.id}' : display(value);
  }

  Future<void> action(String action, DataRow row) async {
    try {
      if (action == 'copy') {
        await Clipboard.setData(ClipboardData(text: display(row.fields)));
        if (mounted) message(context, 'Record copied.');
      } else if (action == 'duplicate') {
        final fields = {
          for (final f in app.table!.fields.where(
            (f) => f.editable && !f.primary,
          ))
            if (row.fields.containsKey(f.title)) f.title: row.fields[f.title],
        };
        await app.write('POST', [DataRow('', fields)]);
        if (mounted) message(context, 'Record duplicated.');
      } else if (action == 'delete') {
        if (!await confirm(
          context,
          'Delete the record?',
          'Record #${row.id} will be deleted from NocoDB. This cannot be undone.',
          action: 'Delete',
        )) {
          return;
        }
        await app.write('DELETE', [DataRow(row.id, {})]);
        if (mounted) message(context, 'Record deleted.');
      }
    } catch (e) {
      if (mounted) message(context, '$e', error: true);
    }
  }

  Widget rows() {
    final items = app.recordPage?.rows ?? [];
    if (items.isEmpty) {
      return EmptyState(
        title: app.loading ? 'Loading…' : 'No records',
        description: app.search.isNotEmpty || app.filters.isNotEmpty
            ? 'Try changing the search or the filters.'
            : 'The table is empty.',
        icon: Icons.table_rows_outlined,
        action: app.canWrite && !app.loading
            ? FilledButton.icon(
                onPressed: () => open(),
                icon: const Icon(Icons.add),
                label: const Text('New record'),
              )
            : null,
      );
    }
    if (grid) {
      return Scrollbar(
        child: SingleChildScrollView(
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: DataTable(
              showCheckboxColumn: false,
              columns: [
                for (final f in app.table!.fields)
                  DataColumn(label: Text(f.title)),
              ],
              rows: items
                  .map(
                    (r) => material.DataRow(
                      onSelectChanged: (_) => open(r),
                      cells: app.table!.fields
                          .map(
                            (f) => DataCell(
                              SizedBox(
                                width: 160,
                                child: Text(
                                  display(r.fields[f.title]),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              onTap: () => open(r),
                            ),
                          )
                          .toList(),
                    ),
                  )
                  .toList(),
            ),
          ),
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: app.refresh,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(height: 8),
        itemBuilder: (context, i) {
          final row = items[i],
              fields = app.table!.fields
                  .where(
                    (f) => !f.readOnly && !f.relation && f.type != 'Attachment',
                  )
                  .skip(1)
                  .take(3);
          return Card(
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => open(row),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 8, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            title(row),
                            style: Theme.of(context).textTheme.titleSmall,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        PopupMenuButton<String>(
                          tooltip: 'Record actions',
                          onSelected: (a) => action(a, row),
                          itemBuilder: (_) => [
                            const PopupMenuItem(
                              value: 'copy',
                              child: Text('Copy values'),
                            ),
                            if (app.canWrite) ...[
                              const PopupMenuItem(
                                value: 'duplicate',
                                child: Text('Duplicate'),
                              ),
                              const PopupMenuItem(
                                value: 'delete',
                                child: Text('Delete'),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                    Text(
                      '#${row.id}',
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                    if (fields.isNotEmpty) const SizedBox(height: 10),
                    for (final f in fields)
                      Padding(
                        padding: const EdgeInsets.only(top: 5, right: 8),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              width: 108,
                              child: Text(
                                f.title,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Theme.of(
                                    context,
                                  ).colorScheme.onSurfaceVariant,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            Expanded(
                              child: Text(
                                display(row.fields[f.title]).isEmpty
                                    ? '—'
                                    : display(row.fields[f.title]),
                                style: const TextStyle(fontSize: 12),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (app.active == null) {
      return EmptyState(
        title: 'Choose a connection',
        description: 'Open a connection to explore the data on the server.',
        action: FilledButton(
          onPressed: widget.onConnections,
          child: const Text('Connections'),
        ),
      );
    }
    final entities = app.base == null ? app.bases : app.tables;
    return Column(
      children: [
        if (app.loading || app.writing)
          const LinearProgressIndicator(minHeight: 2),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
          child: Row(
            children: [
              if (app.base != null)
                IconButton(
                  onPressed: app.writing
                      ? null
                      : () {
                          app.back();
                          recordSearch.clear();
                          setState(() => listSearch = '');
                        },
                  icon: const Icon(Icons.arrow_back),
                  tooltip: 'Back',
                ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      app.table?.title ?? app.base?.title ?? app.active!.name,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    Text(
                      app.table != null
                          ? '${app.table!.fields.length} fields · API ${app.client!.version.name}'
                          : app.base != null
                          ? 'Tables'
                          : 'Bases',
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                  ],
                ),
              ),
              if (app.table != null)
                IconButton(
                  onPressed: app.toggleFavorite,
                  icon: Icon(app.favorite ? Icons.star : Icons.star_border),
                  tooltip: 'Favorites',
                ),
              IconButton(
                onPressed: app.loading || app.writing ? null : app.refresh,
                icon: const Icon(Icons.refresh),
                tooltip: 'Refresh',
              ),
            ],
          ),
        ),
        if (app.error != null) Notice(app.error!, onRetry: app.refresh),
        if (app.writeReason != null && app.table != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
            child: Text(
              app.writeReason!,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        if (app.table == null) ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: TextField(
              key: ValueKey(
                'entities-${app.active!.id}-${app.base?.id ?? 'bases'}',
              ),
              onChanged: (v) => setState(() => listSearch = v),
              decoration: InputDecoration(
                hintText: app.base == null
                    ? 'Search for a base'
                    : 'Search for a table',
                prefixIcon: const Icon(Icons.search),
                isDense: true,
              ),
            ),
          ),
          Expanded(
            child: entities.isEmpty && !app.loading
                ? EmptyState(
                    title: app.base == null
                        ? 'No accessible bases'
                        : 'No tables',
                    description: 'Check the permissions of the NocoDB token.',
                  )
                : ListView(
                    children: [
                      for (final e in entities.where(
                        (e) => e.title.toLowerCase().contains(
                          listSearch.toLowerCase(),
                        ),
                      ))
                        ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 24,
                            vertical: 4,
                          ),
                          leading: Icon(
                            app.base == null
                                ? Icons.folder_outlined
                                : Icons.table_chart_outlined,
                          ),
                          title: Text(e.title),
                          subtitle: e.description.isEmpty
                              ? null
                              : Text(
                                  e.description,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                          trailing: const Icon(Icons.chevron_right, size: 18),
                          onTap: app.writing
                              ? null
                              : () async {
                                  setState(() => listSearch = '');
                                  if (app.base == null) {
                                    await app.openBase(e);
                                  } else {
                                    recordSearch.clear();
                                    await app.openTable(e);
                                  }
                                },
                        ),
                    ],
                  ),
          ),
        ] else ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 12, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: recordSearch,
                    onChanged: app.setSearch,
                    decoration: const InputDecoration(
                      hintText: 'Search records',
                      prefixIcon: Icon(Icons.search),
                      isDense: true,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute<void>(builder: (_) => QueryEditor(app)),
                  ),
                  icon: Badge(
                    isLabelVisible:
                        app.filters.isNotEmpty || app.sort.isNotEmpty,
                    child: const Icon(Icons.tune),
                  ),
                  tooltip: 'Filters and sorting',
                ),
                IconButton(
                  onPressed: () => setState(() => grid = !grid),
                  icon: Icon(
                    grid
                        ? Icons.view_agenda_outlined
                        : Icons.table_rows_outlined,
                  ),
                  tooltip: grid ? 'List view' : 'Table view',
                ),
              ],
            ),
          ),
          if (app.nativeViews?.available == true &&
              app.nativeViews!.items.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: DropdownButtonFormField<String>(
                key: ValueKey('view-${app.tableKey}'),
                isExpanded: true,
                initialValue: app.viewId,
                decoration: const InputDecoration(
                  labelText: 'NocoDB view',
                  isDense: true,
                ),
                items: [
                  const DropdownMenuItem(value: '', child: Text('All records')),
                  for (final v in app.nativeViews!.items)
                    DropdownMenuItem(value: v.id, child: Text(v.title)),
                ],
                onChanged: (v) => app.applyQuery(view: v ?? ''),
              ),
            ),
          Expanded(child: rows()),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Page ${app.page}${app.recordPage?.total == null ? '' : ' · ${app.recordPage!.total} records'}',
                      style: Theme.of(context).textTheme.labelMedium,
                    ),
                  ),
                  IconButton(
                    onPressed: app.loading || app.page <= 1
                        ? null
                        : app.previousPage,
                    icon: const Icon(Icons.chevron_left),
                    tooltip: 'Previous page',
                  ),
                  IconButton(
                    onPressed: app.loading || app.recordPage?.hasNext != true
                        ? null
                        : app.nextPage,
                    icon: const Icon(Icons.chevron_right),
                    tooltip: 'Next page',
                  ),
                  if (app.canWrite)
                    FilledButton.tonalIcon(
                      onPressed: app.writing ? null : () => open(),
                      icon: const Icon(Icons.add, size: 18),
                      label: const Text('New'),
                    ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }
}
