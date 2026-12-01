<?php

use OCA\Werkstattmanager\Domain\StakisCsv;
use OCA\Werkstattmanager\Service\StakisImport;

test('STAKIS preview is read-only and actual import links customers and vehicles once', function () {
    [$store, $user, $access, $catalog] = setup();
    $service = new StakisImport($store, $catalog, $access);
    $lines = [implode(';', StakisCsv::HEADER)];
    $data = [
        ['Kundennummer' => '0042', 'Name1' => 'Muster GmbH', 'Name3' => 'Filiale', 'Straße' => 'Musterstraße 1',
         'PLZ' => '01234', 'Ort' => 'Musterstadt', 'Email' => 'falsch@@example.test',
         'Kennzeichen' => 'WM-AB 42', 'Fahrgestellnummer' => 'WVW123', 'Erstzulassung' => '09.08.2020',
         'Kilometerstand' => '81000', 'Nächste HU' => '12/28'],
        ['Kundennummer' => '0042', 'Name1' => 'Muster GmbH', 'Kennzeichen' => 'WM-AB 43', 'Fahrgestellnummer' => 'WVW124'],
        ['Kundennummer' => '0043', 'Name1' => 'Vorhanden', 'Kennzeichen' => 'WM-AB 44'],
        ['Kennzeichen' => 'WM-AB 45'],
        ['Kundennummer' => '0044', 'Name1' => 'Zweiter Kunde', 'Kennzeichen' => 'TEST-1'],
        ['Kundennummer' => '0044', 'Name1' => 'Zweiter Kunde', 'Kennzeichen' => 'WM-AA 10', 'Fahrgestellnummer' => 'DUP-VIN'],
        ['Kundennummer' => '0045', 'Name1' => 'Dritter Kunde', 'Kennzeichen' => 'WM-AA 11', 'Fahrgestellnummer' => 'DUPVIN'],
    ];
    foreach ($data as $row) {
        $lines[] = implode(';', array_map(fn ($field) => '"' . ($row[$field] ?? '') . '"', StakisCsv::HEADER));
    }
    $csv = mb_convert_encoding(implode("\r\n", $lines), 'Windows-1252', 'UTF-8');
    $user->uid = 'tablet';
    rejects(fn () => $service->run($csv), 'forbidden');
    $user->uid = 'master';
    $preview = $service->run($csv);
    same([], $store->find('customers'));
    $existing = $catalog->save('customers', ['name' => 'Vorhanden']);
    rejects(fn () => $service->run($csv, $preview['confirmation']), 'conflict');
    $preview = $service->run($csv);
    same([3, 1, 2, 5], [$preview['customers_new'], $preview['customers_blocked'], $preview['vehicles_new'], $preview['vehicles_blocked']]);
    rejects(fn () => $service->run($csv . "\n", $preview['confirmation']), 'conflict');
    $applied = $service->run($csv, $preview['confirmation']);
    same(2, $applied['vehicles_new']);
    $customer = $store->find('customers', ['stakis_customer_number' => '0042'])[0];
    same('Muster GmbH Filiale', $customer['name']);
    same("Musterstraße 1\n01234 Musterstadt", $customer['address']);
    same('', $customer['email']);
    same(false, $customer['deadline_emails']);
    $vehicle = $store->find('vehicles', ['plate' => 'WM-AB 42'])[0];
    same($customer['id'], $vehicle['customer_id']);
    same('2020-08-09', $vehicle['registration']);
    same(null, $vehicle['mileage']);
    same(true, str_contains($vehicle['notes'], 'Kilometerstand: 81000'));
    same(true, str_contains($vehicle['notes'], 'Nächste HU: 12/28'));
    same($existing, $store->get('customers', $existing['id']));
    $repeat = $service->run($csv);
    same([0, 3, 0, 2], [$repeat['customers_new'], $repeat['customers_existing'], $repeat['vehicles_new'], $repeat['vehicles_existing']]);
    $service->run($csv, $repeat['confirmation']);
    same(4, count($store->find('customers')));
    same(3, count($store->find('vehicles')));
});
