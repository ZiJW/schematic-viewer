import assert from "node:assert/strict";
import { getSchematicSearchResults } from "../schematic-viewer/lib/utils/get-schematic-search-results";
const cases = [];
for (const scope of ["A", "B", "C", undefined]) {
	for (const selectedSheet of ["cpu", "sensor"]) {
		for (const duplicate of [true, false]) {
			for (const sameKey of [true, false]) {
				for (const reverse of [true, false]) {
					const entries = [];
					for (const [name, subcircuit, sheet, x] of [
						["U1", "A", "cpu", 0.6],
						["U2", "B", "cpu", 0.1],
						["U3", "A", "sensor", 0.4],
						["U4", "B", "sensor", 0.2],
					]) {
						const key = subcircuit === "A" || sameKey ? "common" : "other";
						entries.push(
							{
								type: "source_component",
								source_component_id: name,
								name,
								ftype: "simple_chip",
							},
							{
								type: "source_port",
								source_port_id: "port" + name,
								source_component_id: name,
								name: "pin1",
							},
							{
								type: "schematic_port",
								schematic_port_id: "sp" + name,
								source_port_id: "port" + name,
								schematic_sheet_id: sheet,
								center: { x, y: 0 },
							},
						);
						for (let i = 0; i < (duplicate ? 2 : 1); i++)
							entries.push({
								type: "source_trace",
								source_trace_id: "tr" + name + i,
								subcircuit_id: subcircuit,
								subcircuit_connectivity_map_key: key,
								connected_source_net_ids: [],
								connected_source_port_ids: ["port" + name],
							});
					}
					entries.push({
						type: "schematic_net_label",
						schematic_net_label_id: "left",
						source_net_id: "common",
						text: "VCC",
						center: { x: 0, y: 0 },
						anchor_side: "bottom",
						subcircuit_id: scope,
						schematic_sheet_id: selectedSheet,
					});
					const hits = getSchematicSearchResults(
						reverse ? entries.reverse() : entries,
						"vcc",
					);
					assert.equal(hits.length, 1);
					const component =
						scope === "A" || (!scope && !sameKey)
							? selectedSheet === "cpu"
								? "U1"
								: "U3"
							: scope === "B" && sameKey
								? selectedSheet === "cpu"
									? "U2"
									: "U4"
								: undefined;
					const expected = component
						? "Connected to " + component + ".pin1"
						: undefined;
					assert.equal(hits[0].detail, expected);
					cases.push({
						scope: scope ?? null,
						selectedSheet,
						duplicate,
						sameKey,
						reverse,
						expected: expected ?? null,
						observed: hits[0].detail ?? null,
					});
				}
			}
		}
	}
}
await Bun.write("evidence/scope-results.json", JSON.stringify(cases, null, 2));
console.log(
	cases.length,
	"cases passed,",
	cases.filter((c) => c.observed === null).length,
	"deliberately blank, no duplicate rows",
);
