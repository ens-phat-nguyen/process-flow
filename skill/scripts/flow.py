#!/usr/bin/env python3
"""Checks the data of a process and writes the page. No packages. flow.mjs does exactly the same.

  python3 flow.py check data.json
  python3 flow.py build data.json [-o page.html]
  python3 flow.py extract page.html [-o data.json]
  python3 flow.py --version
"""
import json
import os
import re
import sys
import unicodedata

SLOT = '<script type="application/json" id="data">'
END = '</' + 'script>'
ID = re.compile(r'[A-Za-z][A-Za-z0-9_-]*\Z')
PLACEHOLDERS = ['chưa rõ', 'không rõ', 'chưa biết', 'không biết', 'unknown', 'not known', 'n/a', 'tbd', 'todo', '?', '...', '…']
KEYS = {
    'top': ['version', 'lang', 'title', 'summary', 'roles', 'stages', 'starts', 'steps', 'decisions', 'ends', 'connections', 'tabs'],
    'roles': ['id', 'name', 'about', 'kind'],
    'stages': ['name', 'about', 'lead'],
    'starts': ['id', 'name', 'description'],
    'steps': ['id', 'name', 'role', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'needsPerson', 'mayAsk', 'waitsForAll'],
    'decisions': ['id', 'name', 'decider', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'mayAsk', 'outcomes', 'waitsForAll'],
    'ends': ['id', 'name', 'description', 'waitsForAll'],
    'outcomes': ['label', 'to', 'when', 'loop', 'limit'],
    'connections': ['from', 'to', 'label', 'when', 'loop', 'limit'],
    'tabs': ['id', 'name', 'question', 'icon', 'items'],
    'things': ['id', 'name', 'description', 'facts', 'links'],
    'facts': ['label', 'text'],
}
ICONS = ['box', 'tool', 'book', 'bolt', 'bot', 'place', 'shield', 'money', 'warning', 'folder', 'list', 'truck']
BUILT_IN = ['flow', 'people', 'roles', 'vai trò', 'rules', 'rules and decisions', 'quy trình', 'con người', 'quy tắc', 'quy tắc và quyết định']


def nfc(s):
    return unicodedata.normalize('NFC', s)
LISTS = ['inputs', 'outputs', 'tools', 'rules']
ROLE_KINDS = ['person', 'service', 'agent']
ITEMS = ['starts', 'steps', 'decisions', 'ends']


class Bad(Exception):
    pass


def syntax(s):
    """Where the text stops being JSON, or None."""
    n = len(s)
    i = 0

    def fail(expected):
        before = s[:i].split('\n')
        raise Bad(len(before), len(before[-1]) + 1, expected)

    def at(k):
        return s[k] if k < n else ''

    def space():
        nonlocal i
        while i < n and s[i] in ' \t\r\n':
            i += 1

    def string():
        nonlocal i
        i += 1
        while i < n and s[i] != '"':
            if s[i] < ' ':
                fail('no line break or control character inside a string')
            if s[i] == '\\':
                i += 1
                if at(i) == 'u':
                    if not re.match(r'[0-9a-fA-F]{4}\Z', s[i + 1:i + 5]):
                        fail('four hex digits after \\u')
                    i += 4
                elif not at(i) or at(i) not in '"\\/bfnrt':
                    fail('a valid escape after \\')
            i += 1
        if at(i) != '"':
            fail('a closing "')
        i += 1

    def value(depth):
        nonlocal i
        space()
        if depth > 40:
            fail('less nesting')
        c = at(i)
        if c in ('{', '['):
            end = '}' if c == '{' else ']'
            i += 1
            space()
            if at(i) == end:
                i += 1
                return
            while True:
                if c == '{':
                    space()
                    if at(i) != '"':
                        fail('a key in double quotes (no trailing comma)')
                    string()
                    space()
                    if at(i) != ':':
                        fail(':')
                    i += 1
                value(depth + 1)
                space()
                if at(i) == end:
                    i += 1
                    return
                if at(i) != ',':
                    fail(', or %s (a " inside a string must be written \\")' % end)
                i += 1
        if c == '"':
            return string()
        word = re.match(r'(-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?|true|false|null)', s[i:i + 40])
        if not word:
            fail('a value (no trailing comma, no comment)')
        i += len(word.group(0))

    try:
        value(0)
        space()
        if i < n:
            fail('the end of the file')
    except Bad as e:
        return e.args
    return None


def is_whole(v):
    return not isinstance(v, bool) and isinstance(v, (int, float)) and v == int(v)


def check(data):
    problems = []

    def add(path, what):
        problems.append('%s: %s' % (path, what))

    if not isinstance(data, dict):
        return ['(top): the file must hold one object { ... }.']
    visible = []

    def text(obj, key, path, required):
        if key not in obj:
            if required:
                add(path, '"%s" is missing. Add it.' % key)
            return ''
        v = obj[key]
        if not isinstance(v, str):
            add('%s.%s' % (path, key), 'must be a text in quotes.')
            return ''
        clean = v.strip()
        if required and not clean:
            add('%s.%s' % (path, key), 'is empty. Write it.')
        if clean.lower() in PLACEHOLDERS:
            add('%s.%s' % (path, key), '"%s" is a placeholder. When the person does not know something, leave the field out.' % clean)
        if clean:
            visible.append(('%s.%s' % (path, key), clean))
        return clean

    def keys(obj, kind, path):
        for k in obj:
            if k not in KEYS[kind]:
                add(path, '"%s" is not a field here. Fields: %s.' % (k, ', '.join(KEYS[kind])))

    def items_of(obj, key, path):
        if key not in obj:
            return []
        v = obj[key]
        if not isinstance(v, list):
            add(path + key, 'must be a list [ ... ].')
            return []
        out = []
        for i, x in enumerate(v):
            p = '%s%s[%d]' % (path, key, i)
            if isinstance(x, dict):
                out.append((x, p))
            else:
                add(p, 'must be an object { ... }.')
        return out

    keys(data, 'top', '(top)')
    version = data.get('version', 1)
    if isinstance(version, bool) or version != 1:
        add('version', 'must be 1.')
    if data.get('lang') not in ('vi', 'en'):
        add('lang', 'must be "vi" or "en": the language of the process. For another language use "en".')
    text(data, 'title', '(top)', True)
    text(data, 'summary', '(top)', False)

    roles = {}
    for r, path in items_of(data, 'roles', ''):
        keys(r, 'roles', path)
        rid = r.get('id') if isinstance(r.get('id'), str) else ''
        if not ID.match(rid):
            add(path + '.id', 'must be letters without accents, digits, - or _, starting with a letter.')
        elif rid in roles:
            add(path + '.id', '"%s" is used twice. Give each role its own id.' % rid)
        roles[rid] = True
        text(r, 'name', path, True)
        text(r, 'about', path, False)
        if 'kind' in r and r['kind'] not in ROLE_KINDS:
            add(path + '.kind', 'must be one of: %s. Leave it out for a person or a team.' % ', '.join(ROLE_KINDS))

    # One role, or, where several people do it or decide together, a list of them.
    def role(obj, key, path, several=False):
        v = obj.get(key, '')
        if v == '':
            return

        def one(rid, at):
            if not isinstance(rid, str):
                add(at, 'must be the id of a role, in quotes' + (', or a list of ids.' if several else '.'))
            elif rid not in roles:
                add(at, '"%s" is not the id of a role. Use one of: %s, add the role to "roles", or leave "%s" out.' % (rid, ', '.join(roles) or '(none yet)', key))

        if not several or not isinstance(v, list):
            return one(v, '%s.%s' % (path, key))
        if not v:
            add('%s.%s' % (path, key), 'is an empty list. Name the role, or leave "%s" out.' % key)
        for i, rid in enumerate(v):
            one(rid, '%s.%s[%d]' % (path, key, i))
            if isinstance(rid, str) and v.index(rid) < i:
                add('%s.%s[%d]' % (path, key, i), '"%s" is named twice.' % rid)

    items = {}
    every = []
    stages = set()
    links = []

    def link(obj, path, source):
        if 'loop' in obj and not isinstance(obj['loop'], bool):
            add(path + '.loop', 'must be true or false.')
        limit = obj.get('limit')
        if 'limit' in obj and not (is_whole(limit) and limit > 0):
            add(path + '.limit', 'must be a whole number above 0.')
        if 'limit' in obj and obj.get('loop') is not True:
            add(path + '.limit', 'only a way that goes back has a limit. Add "loop": true or remove "limit".')
        text(obj, 'when', path, False)
        many = obj.get('to')
        if not isinstance(many, list):
            links.append({'from': source, 'to': many if isinstance(many, str) else '', 'path': path, 'loop': obj.get('loop') is True})
            return
        # A list: these ways all start together.
        if len(many) < 2 or len(many) > 4:
            add(path + '.to', 'a list means these ways all start at the same time: name two to four boxes, or write one id as text.')
        if obj.get('loop') is True:
            add(path + '.loop', 'a way back leads to one box. Write "to" as one id.')
        split = {'from': source, 'path': path, 'heads': []}
        for i, to in enumerate(many):
            if not isinstance(to, str):
                add('%s.to[%d]' % (path, i), 'must be the id of a box, in quotes.')
            elif many.index(to) < i:
                add('%s.to[%d]' % (path, i), '"%s" is named twice.' % to)
            else:
                split['heads'].append(to)
                links.append({'from': source, 'to': to, 'path': path, 'loop': obj.get('loop') is True, 'split': split})
        splits.append(split)

    splits = []

    for kind in ITEMS:
        for x, path in items_of(data, kind, ''):
            keys(x, kind, path)
            iid = x.get('id') if isinstance(x.get('id'), str) else ''
            name = text(x, 'name', path, True)
            if not ID.match(iid):
                add(path + '.id', 'must be letters without accents, digits, - or _, starting with a letter.')
            elif iid in items:
                add(path + '.id', '"%s" is used twice (also at %s). Give each box its own id.' % (iid, items[iid]['path']))
            else:
                item = {'id': iid, 'kind': kind, 'path': path, 'label': '"%s"' % (name or iid)}
                items[iid] = item
                every.append(item)
            text(x, 'description', path, False)
            if 'waitsForAll' in KEYS[kind] and 'waitsForAll' in x:
                if not isinstance(x['waitsForAll'], bool):
                    add(path + '.waitsForAll', 'must be true or false.')
                elif x['waitsForAll'] and iid in items and items[iid]['path'] == path:
                    items[iid]['waits'] = True
            for key in ('timeLimit', 'mayAsk'):
                if key in KEYS[kind]:
                    text(x, key, path, False)
            if 'stage' in KEYS[kind]:
                stage = text(x, 'stage', path, False)
                if stage:
                    stages.add(stage)
            for key in LISTS:
                if key not in KEYS[kind] or key not in x:
                    continue
                if not isinstance(x[key], list):
                    add('%s.%s' % (path, key), 'must be a list of texts ["...", "..."].')
                else:
                    for i, v in enumerate(x[key]):
                        text({i: v}, i, '%s.%s' % (path, key), True)
            if kind == 'steps':
                role(x, 'role', path, True)
                if 'needsPerson' in x and not isinstance(x['needsPerson'], bool):
                    add(path + '.needsPerson', 'must be true or false.')
            if kind == 'decisions':
                role(x, 'decider', path, True)
                outcomes = items_of(x, 'outcomes', path + '.')
                if len(outcomes) < 2:
                    add(path + '.outcomes', 'the decision "%s" needs at least two outcomes, for example the yes way and the no way. Ask the person what happens otherwise.' % name)
                for o, p in outcomes:
                    keys(o, 'outcomes', p)
                    text(o, 'label', p, True)
                    link(o, p, iid)

    for c, path in items_of(data, 'connections', ''):
        keys(c, 'connections', path)
        text(c, 'label', path, False)
        source = c.get('from') if isinstance(c.get('from'), str) else ''
        a = items.get(source)
        if not a:
            add(path + '.from', 'there is no box with the id "%s".' % source)
        elif a['kind'] == 'ends':
            add(path + '.from', '%s is an end. Nothing leads out of an end.' % a['label'])
        elif a['kind'] == 'decisions':
            add(path, '%s is a decision. Write its ways in its own "outcomes", not in "connections".' % a['label'])
        link(c, path, source)
        if 'label' in c:
            for l in links:
                if l['path'] == path:
                    l['labelled'] = True

    good = []
    for l in links:
        a = items.get(l['from'])
        if not a:
            continue
        b = items.get(l['to'])
        if not b:
            add(l['path'] + '.to', '%s leads to "%s", but there is no box with that id. Add the box or point to another.' % (a['label'], l['to']))
        elif b['kind'] == 'starts':
            add(l['path'] + '.to', '%s leads into the start %s. Point to the first step instead.' % (a['label'], b['label']))
        elif a is b:
            add(l['path'] + '.to', '%s leads to itself. Point to another box.' % a['label'])
        else:
            good.append(l)
    for s, path in items_of(data, 'stages', ''):
        keys(s, 'stages', path)
        name = text(s, 'name', path, True)
        text(s, 'about', path, False)
        role(s, 'lead', path)
        if name and name not in stages:
            add(path + '.name', 'no step or decision has "stage": "%s". Use the same words, or remove this entry.' % name)
    if not any(i['kind'] == 'starts' for i in every):
        add('starts', 'is missing. Say where the work begins.')
    if not any(i['kind'] == 'ends' for i in every):
        add('ends', 'is missing. Say where the work ends.')
    if not any(i['kind'] in ('steps', 'decisions') for i in every):
        add('steps', 'is missing. A process needs at least one step.')

    out = {}
    into = {}
    for l in good:
        out.setdefault(l['from'], []).append(l)
        into.setdefault(l['to'], []).append(l)
    for i in every:
        if i['kind'] in ('starts', 'steps') and not out.get(i['id']):
            add(i['path'], '%s leads nowhere. Add a connection from "%s" to the next step or to an end.' % (i['label'], i['id']))

    # Reachable from a start. A part that is cut off is named where it begins, not box by box.
    def walk(first, step):
        seen = list(dict.fromkeys(first))
        known = set(seen)
        for node in seen:
            for x in step(node):
                if x not in known:
                    known.add(x)
                    seen.append(x)
        return known

    starts = [i['id'] for i in every if i['kind'] == 'starts']
    reached = walk(starts, lambda k: [l['to'] for l in out.get(k, [])])
    if starts:
        lost = [i for i in every if i['id'] not in reached]
        heads = [i for i in lost if not any(not l['loop'] and l['from'] not in reached for l in into.get(i['id'], []))]
        for i in heads or lost[:1]:
            add(i['path'], '%s cannot be reached from a start. Connect an earlier step to it, or remove it.' % i['label'])

    # A circle that nothing marks. Without recursion: a long process must not overflow.
    state = {}
    for first in starts + [i['id'] for i in every]:
        if first in state:
            continue
        state[first] = 1
        stack = [(first, iter(out.get(first, [])))]
        while stack:
            node, rest = stack[-1]
            l = next(rest, None)
            if l is None:
                state[node] = 2
                stack.pop()
            elif not l['loop']:
                if state.get(l['to']) == 1:
                    add(l['path'], 'this way goes back from %s to %s. Mark it with "loop": true.' % (items[l['from']]['label'], items[l['to']]['label']))
                elif l['to'] not in state:
                    state[l['to']] = 1
                    stack.append((l['to'], iter(out.get(l['to'], []))))

    # Only when nothing else is wrong: another fault is then not the cause.
    ends = [i['id'] for i in every if i['kind'] == 'ends']
    finishes = walk(ends, lambda k: [l['from'] for l in into.get(k, [])])
    stuck = next((i for i in every if i['id'] in reached and i['id'] not in finishes), None)
    if ends and stuck and not problems:
        add(stuck['path'], 'from %s no end can be reached. Add a way out of this circle.' % stuck['label'])
    if not problems:
        together(add, every, items, good, splits)

    # Extra tabs: things of one kind, each linked to the flow, to a person or to a thing of another tab.
    things = {}
    tabs = items_of(data, 'tabs', '')
    if len(tabs) > 4:
        add('tabs', 'there are %d tabs; at most 4. Keep the ones that matter most and write the rest as text in the steps.' % len(tabs))
    tab_ids = set()
    for tab, path in tabs:
        keys(tab, 'tabs', path)
        tid = tab.get('id') if isinstance(tab.get('id'), str) else ''
        if not ID.match(tid):
            add(path + '.id', 'must be letters without accents, digits, - or _, starting with a letter.')
        elif tid in tab_ids:
            add(path + '.id', '"%s" is used twice. Give each tab its own id.' % tid)
        tab_ids.add(tid)
        name = text(tab, 'name', path, True)
        question = text(tab, 'question', path, True)
        if len(name) > 30:
            add(path + '.name', 'is too long for a tab: 30 characters at most.')
        if len(question) > 60:
            add(path + '.question', 'is too long: 60 characters at most.')
        if nfc(name).lower() in BUILT_IN:
            add(path + '.name', 'the page already has the tab "%s". Remove this one.' % name)
        if 'icon' in tab and tab['icon'] not in ICONS:
            add(path + '.icon', 'must be one of: %s.' % ', '.join(ICONS))
        if 'items' not in tab or tab['items'] == []:
            add(path + '.items', 'this tab has no items. Add them, or remove the tab.')
        for x, p in items_of(tab, 'items', path + '.'):
            keys(x, 'things', p)
            xid = x.get('id') if isinstance(x.get('id'), str) else ''
            label = text(x, 'name', p, True)
            thing = {'id': xid, 'path': p, 'tab': path, 'label': '"%s"' % (label or xid), 'links': [], 'written': False}
            if not ID.match(xid):
                add(p + '.id', 'must be letters without accents, digits, - or _, starting with a letter.')
            elif xid in things or xid in items or xid in roles:
                add(p + '.id', '"%s" is already the id of a role, a box or another item. Give each its own id.' % xid)
            else:
                things[xid] = thing
            text(x, 'description', p, False)
            if 'facts' in x and not isinstance(x['facts'], list):
                add(p + '.facts', 'must be a list like [{"label": "...", "text": "..."}].')
            else:
                for f, q in items_of(x, 'facts', p + '.'):
                    keys(f, 'facts', q)
                    text(f, 'label', q, True)
                    text(f, 'text', q, True)
            if 'links' not in x:
                continue
            thing['written'] = not isinstance(x['links'], list) or len(x['links']) > 0
            if not isinstance(x['links'], list):
                add(p + '.links', 'must be a list of ids, for example ["step-id"].')
            else:
                for i, v in enumerate(x['links']):
                    if not isinstance(v, str):
                        add('%s.links[%d]' % (p, i), 'must be a text in quotes: an id, or the words of a stage.')
                    else:
                        thing['links'].append((v.strip(), '%s.links[%d]' % (p, i)))
    stage_words = {nfc(s) for s in stages}
    linked = set()
    for thing in things.values():
        for to, p in thing['links']:
            other = things.get(to)
            box = items.get(to)
            if other:
                if other['tab'] == thing['tab']:
                    add(p, '%s and %s are on the same tab. Link to steps, decisions, stages, roles or items of other tabs.' % (thing['label'], other['label']))
                else:
                    linked.add(to)
            elif box and to in roles:
                add(p, '"%s" is both the id of a role and of a box. Rename one of them.' % to)
            elif box:
                if box['kind'] in ('starts', 'ends'):
                    add(p, '%s is a start or an end. Link to a step, decision, stage, role or an item of another tab.' % box['label'])
            elif to not in roles and nfc(to) not in stage_words:
                add(p, 'there is nothing called "%s". Use the id of a step, decision, role or item of another tab, or the exact words of a stage.' % to)
    for thing in things.values():
        if not thing['written'] and thing['id'] not in linked:
            add(thing['path'], '%s is linked to nothing. Add to its "links" the id of the step where it is used, or remove it.' % thing['label'])

    # The page must never show an internal code.
    codes = [c for c in list(items) + list(roles) + list(things) if len(c) >= 3 and re.search(r'[0-9_-]', c)]
    for path, value in visible:
        for code in codes:
            if re.search(r'(^|[^A-Za-z0-9_-])%s($|[^A-Za-z0-9_-])' % code, value):
                add(path, 'shows the internal code "%s". Write the name of the step or person instead.' % code)
    return problems


def together(add, every, items, links, splits):
    """Ways that start together, and the boxes that wait for all of them. Only run on data that is otherwise sound."""
    ahead = {}
    for l in links:
        if not l['loop']:
            ahead.setdefault(l['from'], []).append(l['to'])

    def reach(first, stop=None):
        seen = [first]
        known = {first}
        for node in seen:
            for to in ahead.get(node, []):
                if to != stop and to not in known:
                    known.add(to)
                    seen.append(to)
        return known

    def name(i):
        return items[i]['label']

    for s in splits:
        if any(l['from'] == s['from'] and l.get('split') is not s for l in links) and items[s['from']]['kind'] != 'decisions':
            add(s['path'] + '.to', '%s starts ways together, so it can have no other way out. Put them all in one "to" list, or add a decision for the other way.' % name(s['from']))
    waits = [i['id'] for i in every if i.get('waits')]
    used = set()
    for s in splits:
        whole = [reach(h) for h in s['heads']]
        common = [w for w in waits if all(w in got for got in whole)]
        s['join'] = next((w for w in common if not any(o != w and w in reach(o) for o in common)), None)
        if s['join']:
            used.add(s['join'])
        s['ways'] = [set() if h == s['join'] else reach(h, s['join']) for h in s['heads']]
        if s['join'] in s['heads']:
            add(s['path'] + '.to', '%s waits for all the ways that start together at %s, but one way leads straight to it with no step of its own. Add the step of that way, or take it out of the list.' % (name(s['join']), name(s['from'])))
    for w in waits:
        if w in used:
            continue
        part = next((s for s in splits if any(w in way for way in s['ways'])), None)
        if not part:
            add(items[w]['path'], '%s has "waitsForAll", but no ways that start together lead to it. Write "to" as a list where they start, or remove "waitsForAll".' % name(w))
        else:
            head = next(h for h, way in zip(part['heads'], part['ways']) if w not in way)
            add(items[w]['path'], '%s waits for all, but the way that starts at %s can never reach it. Connect that way to it, or remove "waitsForAll".' % (name(w), name(head)))
    for s in splits:
        within = set().union(*s['ways'])
        for box in every:
            on = [i for i, way in enumerate(s['ways']) if box['id'] in way]
            if not on:
                continue
            into = [l for l in links if l['to'] == box['id'] and not l['loop']]
            # An end that either way may run into, by a decision or a named way, stops everything: it is no wait.
            stops = box['kind'] == 'ends' and all(items[l['from']]['kind'] == 'decisions' or l.get('labelled') for l in into if l['from'] in within)
            if len(on) > 1 and not stops:
                add(box['path'], '%s is reached from two ways that start together at %s. If the work waits there for all of them, add "waitsForAll": true. Otherwise give each way its own box.' % (name(box['id']), name(s['from'])))
            elif box['kind'] != 'ends' and any(l['from'] not in within and l.get('split') is not s for l in into):
                add(box['path'], '%s is on one of the ways that start together at %s, and something outside those ways also leads to it. Give that other way its own box, or lead it to where the ways start.' % (name(box['id']), name(s['from'])))
        for l in links:
            if not l['loop']:
                continue
            a = next((i for i, way in enumerate(s['ways']) if l['from'] in way), -1)
            b = next((i for i, way in enumerate(s['ways']) if l['to'] in way), -1)
            if a >= 0 and b >= 0 and a != b and l['to'] not in s['ways'][a]:
                add(l['path'], 'this way goes back from %s into another of the ways that run at the same time. Lead it back to %s or a box before it.' % (name(l['from']), name(s['from'])))


def escape_html(s):
    return re.sub(r'[&<>"\']', lambda m: '&#%d;' % ord(m.group(0)), s)


def read(path):
    with open(path, encoding='utf-8', errors='replace', newline='') as f:
        return f.read().lstrip('\ufeff')


def write(path, text):
    with open(path, 'w', encoding='utf-8', errors='replace', newline='') as f:
        f.write(text)


def stop(code, message):
    print(message)
    sys.exit(code)


def version():
    """The number lives in SKILL.md, and only there."""
    return re.search(r'^  version: "([^"]+)"', read(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'SKILL.md')), re.M).group(1)


def main(args):
    if args[:1] == ['--version']:
        stop(0, version())
    command, source_path, flag, output = (args + [None] * 4)[:4]
    if command not in ('check', 'build', 'extract') or not source_path or (flag is not None and (flag != '-o' or not output)):
        stop(2, 'Usage: check <data.json> | build <data.json> [-o <page.html>] | extract <page.html> [-o <data.json>]')
    try:
        source = read(source_path)
    except OSError:
        stop(2, 'Cannot read %s' % source_path)
    if command == 'extract':
        start = source.find(SLOT)
        end = source.find(END, start + len(SLOT))
        body = 'null' if start < 0 else source[start + len(SLOT):end].strip()
        if body == 'null':
            stop(1, '%s holds no process data.' % source_path)
        to = output or re.sub(r'\.html?\Z', '', source_path, flags=re.I) + '.json'
        write(to, body + '\n')
        stop(0, 'Wrote %s' % os.path.abspath(to))
    bad = syntax(source)
    if bad:
        stop(1, '%s is not valid JSON: line %d, column %d: expected %s.' % ((source_path,) + bad))
    data = json.loads(source)
    problems = check(data)
    if problems:
        stop(1, '%d problem(s). Fix them in %s and run again.\n%s' % (len(problems), source_path, '\n'.join('%d. %s' % (i + 1, p) for i, p in enumerate(problems))))
    if command == 'check':
        stop(0, 'OK: no problems.')
    template = read(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'page.html'))
    empty = SLOT + 'null' + END
    if empty not in template:
        stop(2, 'assets/page.html has no empty place for data.')
    # With every "<" escaped, the data cannot end the element it sits in.
    page = template.replace('<html lang="vi">', '<html lang="%s">' % data['lang'], 1)
    page = page.replace('<title></title>', '<title>%s</title>' % escape_html(data['title'].strip()), 1)
    page = page.replace(empty, SLOT + source.strip().replace('<', '\\u003c') + END, 1)
    to = output or re.sub(r'\.(json|txt)\Z', '', source_path, flags=re.I) + '.html'
    write(to, page)
    stop(0, 'Wrote %s' % os.path.abspath(to))


if __name__ == '__main__':
    # A terminal on Windows may not take Vietnamese text by itself.
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', newline='\n')
    main(sys.argv[1:])
