import test from 'node:test';
import assert from 'node:assert/strict';
import { extractEmails } from './allowed-emails.js';

test('wyciąganie adresów z różnych formatów pliku', () => {
  const text = [
    '﻿# komentarz – pomijany',
    'jan.kowalski@forcom.com.pl',
    '  ANNA.Nowak@Forcom.com.pl  ',
    'Piotr Zieliński <piotr.zielinski@forcom.com.pl>; ewa@forcom.com.pl',
    'marek@forcom.com.pl, jan.kowalski@forcom.com.pl',
    '"Kasia" <kasia@forcom.com.pl>',
    '',
    'to nie jest adres',
    'niepelny@adres',
  ].join('\r\n');
  const { valid, invalid } = extractEmails(text);
  assert.deepEqual(valid.sort(), [
    'anna.nowak@forcom.com.pl', 'ewa@forcom.com.pl', 'jan.kowalski@forcom.com.pl',
    'kasia@forcom.com.pl', 'marek@forcom.com.pl', 'piotr.zielinski@forcom.com.pl',
  ]);
  assert.deepEqual(invalid, ['to nie jest adres', 'niepelny@adres']);
});
