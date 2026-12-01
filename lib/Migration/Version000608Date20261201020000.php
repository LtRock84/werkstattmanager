<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

final class Version000608Date20261201020000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();
		foreach ([
			['wm_customers', 'contact_type', Types::STRING, ['length' => 16]],
			['wm_vehicles', 'driver_opt_in', Types::BOOLEAN, []],
			['wm_appointments', 'billing_kind', Types::STRING, ['length' => 16]],
			['wm_orders', 'billing_kind', Types::STRING, ['length' => 16]],
		] as [$name, $field, $type, $columnOptions]) {
			$table = $schema->getTable($name);
			if (!$table->hasColumn($field)) {
				$table->addColumn($field, $type, ['notnull' => false] + $columnOptions);
			}
		}
		return $schema;
	}
}
