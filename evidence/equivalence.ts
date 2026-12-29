import assert from "node:assert/strict";
import { getSchematicSearchResults as original } from "../baseline/lib/utils/get-schematic-search-results";
import { getSchematicSearchResults as patched } from "../schematic-viewer/lib/utils/get-schematic-search-results";
import wifi from "../schematic-viewer/examples/wifi-smart-switch.circuit.json";
import am3352 from "../schematic-viewer/examples/am3352-dev-board-4layer-dogbone.circuit.json";

const summaries = [];
for (const [fixture, circuit] of [
	["wifi-switch", wifi],
	["am3352", am3352],
]) {
	const labels = circuit.filter((e) => e.type === "schematic_net_label");
	const known = new Set(
		circuit.filter((e) => e.type === "source_net").map((e) => e.source_net_id),
	);
	const generated = labels.filter((l) => !known.has(l.source_net_id));
	const seen = new Set();
	const edits = [];
	for (const query of new Set(labels.map((e) => e.text))) {
		const before = original(circuit, query);
		const after = patched(circuit, query);
		assert.equal(after.length, before.length);
		for (const [i, result] of after.entries()) {
			const previous = before[i];
			const label = labels.find(
				(l) => l.schematic_net_label_id === result.target.id,
			);
			if (!label || known.has(label.source_net_id)) {
				assert.deepEqual(previous, result);
				if (label) seen.add(result.target.id);
				continue;
			}
			assert.deepEqual({ ...result, detail: undefined }, previous);
			if (seen.has(result.target.id)) continue;
			seen.add(result.target.id);
			// Independently resolve the closest attached pin with the exact key.
			const pinIds = new Set(
				circuit
					.filter(
						(t) =>
							t.type === "source_trace" &&
							t.subcircuit_connectivity_map_key === label.source_net_id,
					)
					.flatMap((t) => t.connected_source_port_ids),
			);
			const origin = label.anchor_position ?? label.center;
			const attached = circuit
				.filter(
					(p) => p.type === "schematic_port" && pinIds.has(p.source_port_id),
				)
				.map((p) => {
					const pin = circuit.find(
						(e) =>
							e.type === "source_port" && e.source_port_id === p.source_port_id,
					);
					const component = circuit.find(
						(e) =>
							e.type === "source_component" &&
							e.source_component_id === pin.source_component_id,
					);
					return {
						ref: component.name + "." + pin.name,
						dist: Math.hypot(p.center.x - origin.x, p.center.y - origin.y),
					};
				});
			const min = Math.min(...attached.map((p) => p.dist));
			assert.ok(min <= 1);
			const valid = attached
				.filter((p) => Math.abs(p.dist - min) < 1e-8)
				.map((p) => "Connected to " + p.ref);
			assert.ok(valid.includes(result.detail));
			edits.push({
				id: result.target.id,
				term: label.text,
				detail: result.detail,
				nearestOptions: valid,
			});
		}
	}
	assert.equal(seen.size, labels.length);
	assert.equal(edits.length, generated.length);
	summaries.push({
		fixture,
		labels: labels.length,
		unchanged: labels.length - edits.length,
		updated: edits.length,
		edits,
	});
}
await Bun.write(
	"evidence/fixture-comparison.json",
	JSON.stringify(summaries, null, 2),
);
console.log(summaries.map(({ edits, ...counts }) => counts));
