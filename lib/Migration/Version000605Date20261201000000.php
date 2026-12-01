<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

final class Version000605Date20261201000000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();
		$table = $schema->getTable('wm_customers');
		if (!$table->hasColumn('address')) {
			$table->addColumn('address', Types::TEXT, ['notnull' => false]);
		}
		if (!$table->hasColumn('stakis_customer_number')) {
			$table->addColumn('stakis_customer_number', Types::STRING, ['notnull' => false, 'length' => 64]);
		}
		if (!$table->hasIndex('wm_customer_stakis_u')) {
			$table->addUniqueIndex(['stakis_customer_number'], 'wm_customer_stakis_u');
		}
		return $schema;
	}
}
