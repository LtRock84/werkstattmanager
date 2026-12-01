"""Multipart import against the same disposable Nextcloud and SQL database."""
import json
import urllib.error
import urllib.request
import uuid


def check(base, passwords, client_type):
    master = client_type(base, 'ci-master', passwords['master'])
    tablet = client_type(base, 'ci-tablet', passwords['tablet'])
    header = ('Kundennummer;Anrede;Name1;Name2;Name3;Straße;PLZ;Ort;Länderkennzeichen;Telefon;Mobil;'
              'Email;Fax;Homepage;Kennzeichen;Fahrgestellnummer;Hersteller;Typ;Erstzulassung;Kilometerstand;'
              'KBANr;Fahrzeugklasse;Motorcode;KW;PS;Hubraum;Farbe;Farbcode;Höchst KM/h;Leergewicht in KG;'
              'Laenge;Breite;Höhe;Letzte HU;Letzte AU;Letzte SP;Letzte UVV;'
              'Nächste HU;Nächste AU;Nächste SP;Nächste UVV')
    fields = {'Kundennummer': '000066', 'Name1': 'CI STAKIS GmbH', 'Straße': 'Musterstraße 1',
              'PLZ': '01234', 'Ort': 'Musterstadt', 'Kennzeichen': 'CI-STAKIS-66',
              'Fahrgestellnummer': 'CITESTWMW00000066', 'Erstzulassung': '01.02.2020'}
    csv = (header + '\r\n' + ';'.join(fields.get(key, '') for key in header.split(';')) + '\r\n').encode('cp1252')

    def request(client, confirmation=None, csrf=True, expected=200):
        boundary = uuid.uuid4().hex
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="stakis.csv"\r\n'
                'Content-Type: text/csv\r\n\r\n').encode() + csv + b'\r\n'
        if confirmation:
            body += (f'--{boundary}\r\nContent-Disposition: form-data; name="confirmation"\r\n\r\n'
                     f'{confirmation}\r\n').encode()
        body += f'--{boundary}--\r\n'.encode()
        headers = {'Content-Type': f'multipart/form-data; boundary={boundary}'}
        if csrf:
            headers['requesttoken'] = client.csrf
        url = base + '/apps/werkstattmanager/api/v1/stakis-import'
        try:
            response = client.opener.open(urllib.request.Request(url, data=body, headers=headers), timeout=30)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            assert response.status == expected, response.status
            return json.loads(response.read()) if expected == 200 else None

    request(tablet, expected=403)
    request(master, csrf=False, expected=412)
    preview = request(master)
    assert (preview['customers_new'], preview['vehicles_new']) == (1, 1)
    assert not master.call('/api/v1/records/customers?q=CI%20STAKIS')['items']
    request(master, preview['confirmation'])
    customer, = master.call('/api/v1/records/customers?q=CI%20STAKIS')['items']
    assert customer['stakis_customer_number'] == '000066'
    assert customer['address'] == 'Musterstraße 1\n01234 Musterstadt'
    vehicle, = master.call('/api/v1/records/vehicles?q=CI-STAKIS-66')['items']
    assert vehicle['customer_id'] == customer['id'] and vehicle['registration'] == '2020-02-01'
    request(master, preview['confirmation'], expected=409)
    retry = request(master)
    assert (retry['customers_new'], retry['vehicles_new'], retry['vehicles_existing']) == (0, 0, 1)
    print('PASS multipart STAKIS import: CSRF, role, preview, customer/vehicle link and retry')
