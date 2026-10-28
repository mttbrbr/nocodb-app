import 'dart:convert';
import 'package:flutter/material.dart' hide DataRow;
import '../core/models.dart';
import '../state/app_controller.dart';
import 'shared.dart';

class RecordEditor extends StatefulWidget {
  const RecordEditor({required this.app, this.row, super.key});
  final AppController app;
  final DataRow? row;
  @override
  State<RecordEditor> createState() => _RecordEditorState();
}

class _RecordEditorState extends State<RecordEditor> {
  late final TableMeta table;
  late final Map<String, TextEditingController> inputs;
  late final Json values;
  bool saving = false, dirty = false;
  String? error;
  final form = GlobalKey<FormState>();
  bool get creating => widget.row == null;
  @override
  void initState() {
    super.initState();
    table = widget.app.table!;
    values = {...widget.row?.fields ?? {}};
    inputs = {
      for (final f in table.fields.where((f) => f.editable))
        f.title: TextEditingController(text: inputText(f, values[f.title])),
    };
  }

  String inputText(Field f, Object? v) {
    if (v == null) return '';
    if (f.type == 'MultiSelect' && v is List) return v.join(', ');
    if (f.type == 'JSON') return const JsonEncoder.withIndent('  ').convert(v);
    return '$v';
  }

  @override
  void dispose() {
    for (final c in inputs.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> close() async {
    if (saving) return;
    if (dirty &&
        !await confirm(
          context,
          'Uscire dal record?',
          'Le modifiche non salvate andranno perse.',
          action: 'Esci',
        )) {
      return;
    }
    if (mounted) Navigator.pop(context);
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final fields = <String, dynamic>{};
      for (final f in table.fields) {
        if (!f.editable || f.primary && !creating) continue;
        Object? value;
        if (f.type == 'Checkbox') {
          if (!creating || values.containsKey(f.title)) {
            value = values[f.title] ?? false;
          } else {
            continue;
          }
        } else {
          final text = inputs[f.title]?.text ?? '';
          if (creating && text.isEmpty && !f.required) continue;
          value = f.parse(text);
        }
        if (creating ||
            jsonEncode(value) != jsonEncode(widget.row!.fields[f.title])) {
          fields[f.title] = value;
        }
      }
      if (!creating && fields.isEmpty) {
        dirty = false;
        if (mounted) Navigator.pop(context);
        return;
      }
      await widget.app.write(creating ? 'POST' : 'PATCH', [
        DataRow(widget.row?.id ?? '', fields),
      ], original: widget.row?.fields);
      dirty = false;
      if (mounted) {
        message(context, creating ? 'Record creato.' : 'Modifiche salvate.');
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> chooseDate(Field f) async {
    final parsed = DateTime.tryParse(inputs[f.title]!.text)?.toLocal();
    final now = DateTime.now();
    final initial = parsed == null || parsed.year < 1900 || parsed.year > 2200
        ? now
        : parsed;
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(1900),
      lastDate: DateTime(2200),
    );
    if (date == null || !mounted) return;
    var value = date;
    if (f.type == 'DateTime') {
      final time = await showTimePicker(
        context: context,
        initialTime: TimeOfDay.fromDateTime(initial),
      );
      if (time == null) return;
      value = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    }
    setState(() {
      inputs[f.title]!.text = f.type == 'Date'
          ? value.toIso8601String().substring(0, 10)
          : value.toUtc().toIso8601String();
      dirty = true;
    });
  }

  Widget editor(Field f) {
    final locked = !widget.app.canWrite || f.readOnly || f.primary && !creating;
    if (locked || !f.editable) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    f.title,
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
                ),
                Icon(
                  locked ? Icons.lock_outline : Icons.info_outline,
                  size: 14,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ],
            ),
            const SizedBox(height: 6),
            SelectableText(
              display(widget.row?.fields[f.title]).isEmpty
                  ? f.readOnly
                        ? 'Generato da NocoDB'
                        : f.relation
                        ? 'Gestione collegamenti disponibile dopo la creazione'
                        : f.type == 'Attachment'
                        ? 'Allegati da NocoDB'
                        : 'Nessun valore'
                  : display(widget.row?.fields[f.title]),
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
                fontSize: 13,
              ),
            ),
          ],
        ),
      );
    }
    if (f.type == 'Checkbox') {
      return SwitchListTile.adaptive(
        contentPadding: EdgeInsets.zero,
        title: Text(f.title),
        value: values[f.title] == true || values[f.title] == 1,
        onChanged: saving
            ? null
            : (v) => setState(() {
                values[f.title] = v;
                dirty = true;
              }),
      );
    }
    if (f.type == 'SingleSelect') {
      final current = inputs[f.title]!.text;
      return Padding(
        padding: const EdgeInsets.only(bottom: 18),
        child: DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: current.isEmpty ? null : current,
          decoration: InputDecoration(labelText: f.title),
          items: [
            const DropdownMenuItem(value: '', child: Text('Nessuna opzione')),
            for (final option in {
              ...f.options,
              if (current.isNotEmpty) current,
            })
              DropdownMenuItem(value: option, child: Text(option)),
          ],
          onChanged: saving
              ? null
              : (v) {
                  inputs[f.title]!.text = v ?? '';
                  if (!dirty) setState(() => dirty = true);
                },
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: TextFormField(
        key: ValueKey('field-${f.id}'),
        controller: inputs[f.title],
        enabled: !saving,
        readOnly: f.type == 'Date' || f.type == 'DateTime',
        onTap: f.type == 'Date' || f.type == 'DateTime'
            ? () => chooseDate(f)
            : null,
        onChanged: (_) {
          if (!dirty) setState(() => dirty = true);
        },
        keyboardType: f.number
            ? const TextInputType.numberWithOptions(decimal: true, signed: true)
            : f.type == 'Email'
            ? TextInputType.emailAddress
            : f.type == 'PhoneNumber'
            ? TextInputType.phone
            : f.type == 'URL'
            ? TextInputType.url
            : f.type == 'LongText' || f.type == 'JSON'
            ? TextInputType.multiline
            : TextInputType.text,
        minLines: f.type == 'LongText' || f.type == 'JSON' ? 3 : 1,
        maxLines: f.type == 'LongText' || f.type == 'JSON' ? 6 : 1,
        autocorrect: !{'Email', 'URL', 'JSON'}.contains(f.type),
        decoration: InputDecoration(
          labelText: '${f.title}${f.required ? ' *' : ''}',
          helperText: f.type == 'MultiSelect'
              ? 'Valori separati da virgola'
              : null,
          suffixIcon: f.type == 'Date' || f.type == 'DateTime'
              ? const Icon(Icons.calendar_today_outlined, size: 18)
              : null,
        ),
        validator: (v) {
          try {
            f.parse(v ?? '');
            return null;
          } catch (e) {
            return '$e';
          }
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !saving && !dirty,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) close();
    },
    child: Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: saving ? null : close,
          icon: const Icon(Icons.close),
          tooltip: 'Chiudi record',
        ),
        title: Text(creating ? 'Nuovo record' : 'Record #${widget.row!.id}'),
        actions: [
          if (widget.app.canWrite)
            TextButton(
              onPressed: saving ? null : save,
              child: Text(saving ? 'Salvataggio…' : 'Salva'),
            ),
        ],
      ),
      body: Column(
        children: [
          if (saving) const LinearProgressIndicator(minHeight: 2),
          HttpNotice(widget.app.active),
          if (error != null) Notice(error!),
          Expanded(
            child: Form(
              key: form,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [for (final f in table.fields) editor(f)],
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
