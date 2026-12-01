<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

final class Version000607Date20261201010000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();
		foreach (['wm_appointments', 'wm_orders'] as $name) {
			$table = $schema->getTable($name);
			if (!$table->hasColumn('loaner_requested')) {
				$table->addColumn('loaner_requested', Types::BOOLEAN, ['notnull' => true, 'default' => false]);
			}
		}
		return $schema;
	}
}
