<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Domain;

final class StakisCsv {
	public const MAX_BYTES = 2 * 1024 * 1024;
	private const MAX_ROWS = 3000;
	private const CUSTOMER = ['Anrede', 'Name1', 'Name2', 'Name3', 'Straße', 'PLZ', 'Ort', 'Länderkennzeichen', 'Telefon', 'Mobil', 'Email', 'Fax', 'Homepage'];
	private const VEHICLE = ['Kennzeichen', 'Fahrgestellnummer', 'Hersteller', 'Typ', 'Erstzulassung', 'Kilometerstand', 'KBANr', 'Fahrzeugklasse', 'Motorcode', 'KW', 'PS', 'Hubraum', 'Farbe', 'Farbcode', 'Höchst KM/h', 'Leergewicht in KG', 'Laenge', 'Breite', 'Höhe', 'Letzte HU', 'Letzte AU', 'Letzte SP', 'Letzte UVV', 'Nächste HU', 'Nächste AU', 'Nächste SP', 'Nächste UVV'];
	public const HEADER = ['Kundennummer', ...self::CUSTOMER, ...self::VEHICLE];
	private const VEHICLE_MAIN = ['Kennzeichen', 'Fahrgestellnummer', 'Hersteller', 'Typ', 'Erstzulassung'];

	public static function parse(string $raw): array {
		if ($raw === '' || strlen($raw) > self::MAX_BYTES || str_contains($raw, "\0")) {
			throw new Problem('validation', 'Bitte eine STAKIS-CSV-Datei mit höchstens 2 MB auswählen.');
		}
		$text = str_starts_with($raw, "\xEF\xBB\xBF") ? substr($raw, 3) : $raw;
		if (!preg_match('//u', $text)) {
			$text = mb_convert_encoding($text, 'UTF-8', 'Windows-1252');
		}
		$lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $text));
		$header = array_map('trim', self::fields(array_shift($lines) ?? ''));
		if (count(array_unique($header)) !== count($header) || array_diff(self::HEADER, $header)) {
			throw new Problem('validation', 'Die Pflichtspalten des STAKIS-PROFI-Exports fehlen.');
		}
		$rows = [];
		foreach ($lines as $offset => $line) {
			if (trim($line) === '') {
				continue;
			}
			$fields = array_map('trim', self::fields($line, count($header)));
			if (count($fields) !== count($header)) {
				throw new Problem('validation', 'Die Spaltenzahl einer CSV-Zeile stimmt nicht mit der Kopfzeile überein.');
			}
			$rows[$offset + 2] = array_combine($header, $fields);
			if (count($rows) > self::MAX_ROWS) {
				throw new Problem('validation', 'Der STAKIS-Export darf höchstens 3.000 Datenzeilen enthalten.');
			}
		}
		if ($rows === []) {
			throw new Problem('validation', 'Der STAKIS-Export enthält keine Datenzeilen.');
		}
		return $rows;
	}

	private static function fields(string $line, ?int $width = null): array {
		if (str_starts_with($line, '"') && str_ends_with($line, '"')) {
			// STAKIS wraps every cell and may leave literal quotes unescaped.
			$cells = explode('";"', substr($line, 1, -1));
			if ($width === null || count($cells) === $width) {
				return array_map(static fn (string $cell): string => str_replace('""', '"', $cell), $cells);
			}
		}
		return str_getcsv($line, ';', '"', '');
	}

	public static function customer(array $group): array {
		$fields = [];
		foreach (self::CUSTOMER as $field) {
			$values = [];
			foreach ($group as $row) {
				if ($row[$field] !== '') {
					$values[self::nameKey($row[$field])] ??= $row[$field];
				}
			}
			if (count($values) > 1) {
				throw new Problem('customer_details_conflict', 'Abweichende Kundendaten innerhalb derselben STAKIS-Kundennummer.');
			}
			$fields[$field] = $values === [] ? '' : reset($values);
		}
		return [
			'name' => Rules::text(self::join([$fields['Name1'], $fields['Name2'], $fields['Name3']], ' '), 255, true),
			'address' => Rules::text(self::join([
				$fields['Straße'], self::join([$fields['PLZ'], $fields['Ort']], ' '), $fields['Länderkennzeichen'],
			], "\n"), 1000),
			'phone' => Rules::text(self::join(array_unique([$fields['Telefon'], $fields['Mobil']]), ' / '), 255),
			'email' => Rules::text($fields['Email'], 255),
			'notes' => Rules::text(self::notes($fields, ['Anrede', 'Fax', 'Homepage']), 10000),
			'deadline_emails' => false,
		];
	}

	public static function hasVehicle(array $row): bool {
		foreach (self::VEHICLE as $key) {
			if ($row[$key] !== '') {
				return true;
			}
		}
		return false;
	}

	public static function vehicle(array $row): array {
		$date = $row['Erstzulassung'];
		$parsed = $date === '' ? false : \DateTimeImmutable::createFromFormat('!d.m.Y', $date);
		$registration = $parsed && $parsed->format('d.m.Y') === $date ? $parsed->format('Y-m-d') : null;
		$notes = self::notes($row, array_diff(self::VEHICLE, self::VEHICLE_MAIN));
		if ($date !== '' && $registration === null) {
			$notes .= "\nErstzulassung (STAKIS): " . $date;
		}
		return [
			'kind' => 'customer',
			'plate' => Rules::text($row['Kennzeichen'], 255, true),
			'vin' => Rules::text($row['Fahrgestellnummer'], 255),
			'make' => Rules::text($row['Hersteller'], 255),
			'model' => Rules::text($row['Typ'], 255),
			'registration' => $registration,
			'notes' => Rules::text($notes, 10000),
		];
	}

	public static function nameKey(string $value): string {
		return mb_strtolower(preg_replace('/\s+/u', ' ', trim($value)) ?? '', 'UTF-8');
	}

	public static function vehicleKey(string $value): string {
		return mb_strtoupper(preg_replace('/[^\p{L}\p{N}]+/u', '', $value) ?? '', 'UTF-8');
	}

	private static function notes(array $row, array $keys): string {
		$notes = [];
		foreach ($keys as $key) {
			if ($row[$key] !== '') {
				$notes[] = $key . ': ' . $row[$key];
			}
		}
		return $notes === [] ? '' : "Quelle: STAKIS PROFI\n" . implode("\n", $notes);
	}

	private static function join(array $values, string $separator): string {
		return implode($separator, array_filter($values, static fn (string $value): bool => $value !== ''));
	}
}
