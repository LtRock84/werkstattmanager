<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Domain;

final class LoanerPeriod {
	public readonly \DateTimeImmutable $start;
	public readonly \DateTimeImmutable $end;

	public function __construct(string $arrival, ?string $pickup) {
		$zone = new \DateTimeZone('Europe/Berlin');
		$this->start = (new \DateTimeImmutable($arrival))->setTimezone($zone);
		$this->end = $pickup
			? (new \DateTimeImmutable($pickup))->setTimezone($zone)
			: $this->start->modify('tomorrow')->setTime(0, 0);
		if ($this->end <= $this->start) {
			throw new Problem('validation', 'Für den Ersatzwagen muss die Abholung nach der Ankunft liegen.');
		}
	}

	public static function reserved(array $appointment): bool {
		return !empty($appointment['loaner_requested']) && $appointment['status'] === 'confirmed'
			&& !in_array($appointment['stage'], ['collected', 'no_show'], true);
	}

	public function peak(iterable $appointments, ?string $exclude = null): int {
		$changes = [];
		foreach ($appointments as $row) {
			if ($row['id'] === $exclude || !self::reserved($row)) {
				continue;
			}
			$other = new self($row['arrival'], $row['pickup']);
			$from = max($this->start, $other->start)->getTimestamp();
			$to = min($this->end, $other->end)->getTimestamp();
			if ($from < $to) {
				$changes[$from] = ($changes[$from] ?? 0) + 1;
				$changes[$to] = ($changes[$to] ?? 0) - 1;
			}
		}
		ksort($changes, SORT_NUMERIC);
		$occupied = $peak = 0;
		foreach ($changes as $delta) {
			$occupied += $delta;
			$peak = max($peak, $occupied);
		}
		return $peak;
	}
}
