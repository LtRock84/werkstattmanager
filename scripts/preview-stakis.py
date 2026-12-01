#!/usr/bin/env python3
"""Read a STAKIS PROFI export and report import candidates without exposing their values."""

import argparse
import csv
import io
import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path


CUSTOMER_FIELDS = (
    'Anrede', 'Name1', 'Name2', 'Name3', 'Straße', 'PLZ', 'Ort',
    'Länderkennzeichen', 'Telefon', 'Mobil', 'Email',
)
VEHICLE_FIELDS = (
    'Kennzeichen', 'Fahrgestellnummer', 'Hersteller', 'Typ', 'Erstzulassung',
    'KBANr', 'Fahrzeugklasse', 'Kilometerstand', 'Motorcode',
)
REQUIRED_FIELDS = ('Kundennummer', *CUSTOMER_FIELDS, *VEHICLE_FIELDS)


def csv_records(content):
    reader = csv.reader(io.StringIO(content, newline=''), delimiter=';', strict=True)
    while True:
        line = reader.line_num + 1
        values = next(reader, None)
        if values is None:
            return
        yield line, values


def stakis_records(content):
    # Older STAKIS exports quote every cell but can leave literal quotes unescaped.
    for line, text in enumerate(content.split('\n'), 1):
        text = text.rstrip('\r')
        if not text:
            continue
        if not text.startswith('"') or not text.endswith('"'):
            raise ValueError(f'Zeile {line} hat kein gültiges STAKIS-CSV-Format.')
        yield line, [field.replace('""', '"') for field in text[1:-1].split('";"')]


def read_export(path):
    raw = path.read_bytes()
    try:
        content = raw.decode('utf-8-sig')
        encoding = 'UTF-8'
    except UnicodeDecodeError:
        content = raw.decode('cp1252')
        encoding = 'Windows-1252'
    try:
        records = list(csv_records(content))
    except csv.Error:
        records = list(stakis_records(content))
    header = [value.strip() for value in (records[0][1] if records else [])]
    missing = set(REQUIRED_FIELDS) - set(header)
    if missing:
        raise ValueError(f'Erwartete Spalten fehlen: {", ".join(sorted(missing))}')
    if len(set(header)) != len(header):
        raise ValueError('Die Kopfzeile enthält doppelte Spalten.')
    rows = []
    for line, values in records[1:]:
        if not any(value.strip() for value in values):
            continue
        if len(values) != len(header):
            raise ValueError(f'Zeile {line} hat eine abweichende Spaltenzahl.')
        rows.append((line, dict(zip(header, (value.strip() for value in values)))))
    return encoding, rows


def vehicle_identity(value):
    return re.sub(r'[\W_]+', '', value, flags=re.UNICODE).upper()


def preview(rows):
    customers = defaultdict(list)
    vehicles = {}
    plate_rows = defaultdict(list)
    vin_rows = defaultdict(list)
    issues = []
    blocked_customers = set()
    blocked_vehicles = set()

    def issue(code, lines):
        issues.append({'code': code, 'lines': sorted(lines)})

    for line, row in rows:
        number = row['Kundennummer'].upper()
        if number:
            customers[number].append((line, row))
        if not any(row[field] for field in VEHICLE_FIELDS):
            if not number:
                issue('customer_number_missing', [line])
            continue
        vehicles[line] = number
        plate = vehicle_identity(row['Kennzeichen'])
        vin = vehicle_identity(row['Fahrgestellnummer'])
        if plate:
            plate_rows[plate].append(line)
        else:
            issue('vehicle_plate_missing', [line])
            blocked_vehicles.add(line)
        if vin:
            vin_rows[vin].append(line)
        if not number:
            issue('vehicle_customer_missing', [line])
            blocked_vehicles.add(line)
        registration = row['Erstzulassung']
        if registration:
            try:
                datetime.strptime(registration, '%d.%m.%Y')
            except ValueError:
                issue('registration_invalid', [line])

    for number, group in customers.items():
        lines = [line for line, _ in group]
        if not re.fullmatch(r'[A-Z0-9][A-Z0-9_/-]{0,63}', number):
            issue('customer_number_invalid', lines)
            blocked_customers.add(number)
        if not any(row['Name1'] or row['Name2'] or row['Name3'] for _, row in group):
            issue('customer_name_missing', lines)
            blocked_customers.add(number)
        if any(len({row[field].casefold() for _, row in group if row[field]}) > 1
                for field in CUSTOMER_FIELDS):
            issue('customer_details_conflict', lines)
            blocked_customers.add(number)
        invalid_email = [line for line, row in group if row['Email']
                         and not re.fullmatch(r'[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+', row['Email'])]
        if invalid_email:
            issue('customer_email_check', invalid_email)

    for code, identifiers in (('vehicle_plate_duplicate', plate_rows), ('vehicle_vin_duplicate', vin_rows)):
        for lines in identifiers.values():
            if len(lines) > 1:
                issue(code, lines)
                blocked_vehicles.update(lines)
    blocked_vehicles.update(line for line, number in vehicles.items() if number in blocked_customers)
    return {
        'source_rows': len(rows),
        'customer_numbers': len(customers),
        'customers_with_multiple_rows': sum(len(group) > 1 for group in customers.values()),
        'customer_candidates': len(customers) - len(blocked_customers),
        'vehicle_rows': len(vehicles),
        'vehicle_candidates': len(vehicles) - len(blocked_vehicles),
        'vehicles_on_hold': len(blocked_vehicles),
        'issue_counts': dict(sorted(Counter(item['code'] for item in issues).items())),
        'issues': sorted(issues, key=lambda item: (item['lines'][0], item['code'])),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    args = parser.parse_args()
    try:
        encoding, rows = read_export(args.export)
        result = preview(rows)
    except (OSError, UnicodeError, ValueError, csv.Error) as error:
        parser.exit(1, f'STAKIS-Vorschau fehlgeschlagen: {error}\n')
    print(json.dumps({'encoding': encoding, **result}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
