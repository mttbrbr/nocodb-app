import 'package:flutter/material.dart';
import '../core/models.dart';
import '../state/app_controller.dart';

class QueryEditor extends StatefulWidget {
  const QueryEditor(this.app, {super.key});
  final AppController app;
  @override
  State<QueryEditor> createState() => _QueryEditorState();
}

class _QueryEditorState extends State<QueryEditor> {
  late List<FilterRule> filters;
  late List<SortRule> sort;
  late bool matchAll;
  final operators = {
    'eq': 'Uguale',
    'neq': 'Diverso',
    'like': 'Contiene',
    'gt': 'Maggiore',
    'lt': 'Minore',
    'ge': 'Maggiore o uguale',
    'le': 'Minore o uguale',
    'blank': 'Vuoto',
    'notblank': 'Non vuoto',
  };
  @override
  void initState() {
    super.initState();
    filters = [...widget.app.filters];
    sort = [...widget.app.sort];
    matchAll = widget.app.matchAll;
  }

  String name(Field f) =>
      widget.app.client!.version == ApiVersion.v3 ? f.id : f.title;
  @override
  Widget build(BuildContext context) {
    final fields = widget.app.table!.fields;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Filtri e ordinamento'),
        actions: [
          TextButton(
            onPressed: () async {
              await widget.app.applyQuery(
                newFilters: filters,
                newSort: sort,
                all: matchAll,
              );
              if (context.mounted) Navigator.pop(context);
            },
            child: const Text('Applica'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Filtri',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: true, label: Text('AND')),
                  ButtonSegment(value: false, label: Text('OR')),
                ],
                selected: {matchAll},
                onSelectionChanged: (v) => setState(() => matchAll = v.single),
              ),
            ],
          ),
          const SizedBox(height: 16),
          for (var i = 0; i < filters.length; i++)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: filters[i].field,
                            decoration: const InputDecoration(
                              labelText: 'Campo',
                            ),
                            items: fields
                                .map(
                                  (f) => DropdownMenuItem(
                                    value: name(f),
                                    child: Text(f.title),
                                  ),
                                )
                                .toList(),
                            onChanged: (v) => setState(
                              () => filters[i] = FilterRule(
                                v!,
                                filters[i].operator,
                                filters[i].value,
                              ),
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: () => setState(() => filters.removeAt(i)),
                          icon: const Icon(Icons.close),
                          tooltip: 'Rimuovi filtro',
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: filters[i].operator,
                      decoration: const InputDecoration(
                        labelText: 'Condizione',
                      ),
                      items: operators.entries
                          .map(
                            (e) => DropdownMenuItem(
                              value: e.key,
                              child: Text(e.value),
                            ),
                          )
                          .toList(),
                      onChanged: (v) => setState(
                        () => filters[i] = FilterRule(
                          filters[i].field,
                          v!,
                          filters[i].value,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      initialValue: filters[i].value,
                      decoration: const InputDecoration(labelText: 'Valore'),
                      enabled: !filters[i].operator.contains('blank'),
                      onChanged: (v) => filters[i] = FilterRule(
                        filters[i].field,
                        filters[i].operator,
                        v,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: fields.isEmpty
                ? null
                : () => setState(
                    () => filters.add(FilterRule(name(fields.first), 'eq', '')),
                  ),
            icon: const Icon(Icons.add),
            label: const Text('Aggiungi filtro'),
          ),
          const Divider(height: 40),
          const Text(
            'Ordinamento',
            style: TextStyle(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 12),
          for (var i = 0; i < sort.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: sort[i].field,
                      decoration: const InputDecoration(labelText: 'Campo'),
                      items: fields
                          .map(
                            (f) => DropdownMenuItem(
                              value: f.title,
                              child: Text(f.title),
                            ),
                          )
                          .toList(),
                      onChanged: (v) => setState(
                        () => sort[i] = SortRule(
                          v!,
                          descending: sort[i].descending,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => setState(
                      () => sort[i] = SortRule(
                        sort[i].field,
                        descending: !sort[i].descending,
                      ),
                    ),
                    icon: Icon(sort[i].descending ? Icons.south : Icons.north),
                    tooltip: sort[i].descending ? 'Decrescente' : 'Crescente',
                  ),
                  IconButton(
                    onPressed: () => setState(() => sort.removeAt(i)),
                    icon: const Icon(Icons.close),
                    tooltip: 'Rimuovi ordinamento',
                  ),
                ],
              ),
            ),
          OutlinedButton.icon(
            onPressed: fields.isEmpty
                ? null
                : () => setState(() => sort.add(SortRule(fields.first.title))),
            icon: const Icon(Icons.add),
            label: const Text('Aggiungi ordinamento'),
          ),
          const SizedBox(height: 20),
          TextButton(
            onPressed: () => setState(() {
              filters = [];
              sort = [];
              matchAll = true;
            }),
            child: const Text('Ripristina filtri e ordinamenti'),
          ),
        ],
      ),
    );
  }
}
