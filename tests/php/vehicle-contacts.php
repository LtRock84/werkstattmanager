<?php

use OCA\Werkstattmanager\Service\Defects;
use OCA\Werkstattmanager\Service\Catalog;
use OCA\Werkstattmanager\Service\Journal;
use OCA\Werkstattmanager\Service\Access;

test('legacy printed code survives assignment to an own company and ends at holder transfer', function () {
    [$s, , $access, $c, $journal, , $legacy] = setup();
    $d = new Defects($s, $access, $journal, new Session(), new Crypto());
    $token = $d->link($legacy['id'])['token'];
    same($legacy['version'], $s->get('vehicles', $legacy['id'])['version']);
    $own = $c->save('customers', ['name' => 'Beispielfirma', 'contact_type' => 'own_company']);
    $private = $c->save('customers', ['name' => 'Beispielperson', 'contact_type' => 'private']);
    $assign = function (array $owner, bool $enabled = false) use ($s, $c, $legacy): void {
        $current = $s->get('vehicles', $legacy['id']);
        $c->save('vehicles', array_replace($current, ['customer_id' => $owner['id'], 'driver_opt_in' => $enabled]), $legacy['id']);
    };
    $assign($own);
    same($token, $d->linkView($legacy['id'])['token']);
    $d->exchange($token);
    $assign($private);
    same(false, $d->linkView($legacy['id'])['available']);
    rejects(fn () => $d->vehicle(), 'link');
    rejects(fn () => $d->link($legacy['id']), 'vehicle');
    $assign($private, true);
    rejects(fn () => $d->exchange($token), 'link');
    $new = $d->link($legacy['id'])['token'];
    $d->exchange($new);
    $assign($private);
    rejects(fn () => $d->exchange($new), 'link');
});
test('company contact change revokes issued vehicle codes when private opt-in is absent', function () {
    [$s, , $access, $c, $journal] = setup();
    $d = new Defects($s, $access, $journal, new Session(), new Crypto());
    $company = $c->save('customers', ['name' => 'Werkstattkunde', 'contact_type' => 'company']);
    $first = $c->save('vehicles', ['customer_id' => $company['id'], 'plate' => 'F-1']);
    $second = $c->save('vehicles', ['customer_id' => $company['id'], 'plate' => 'F-2']);
    same(2, count($c->list('vehicles', 0, ['customer_id' => $company['id']])['items']));
    $a = $d->link($first['id'])['token']; $b = $d->link($second['id'])['token'];
    $company = $c->save('customers', array_replace($company, ['contact_type' => 'private']), $company['id']);
    $c->save('customers', array_replace($company, ['contact_type' => 'company']), $company['id']);
    rejects(fn () => $d->exchange($a), 'link'); rejects(fn () => $d->exchange($b), 'link');
});
test('booked accounting category follows the contact and stays with the original work', function () {
    [$s, $u, $legacy, , , $book, $orders] = planSetup();
    $access = new Access($u, new Groups(), new Config());
    $c = new Catalog($s, $access, new Journal($s, $access));
    $firm = $c->save('customers', ['name' => 'Eigene Firma', 'contact_type' => 'own_company']);
    $v = $c->save('vehicles', ['plate' => 'TEST-F', 'customer_id' => $firm['id']]);
    $a = $book->save(appointment($v));
    same('fleet', $a['billing_kind']);
    $c->save('customers', array_replace($firm, ['contact_type' => 'company']), $firm['id']);
    same('fleet', $book->convert($a['id'], $a['version'])['billing_kind']);
    same('customer', $book->save(appointment($v))['billing_kind']);
    same('customer', create($orders, $v)['billing_kind']);
    $old = $book->save(appointment($legacy));
    $old = $s->update('appointments', $old, ['billing_kind' => null]);
    $c->save('vehicles', array_replace($s->get('vehicles', $legacy['id']), ['customer_id' => $firm['id']]), $legacy['id']);
    same('fleet', $book->convert($old['id'], $old['version'])['billing_kind']);
});
