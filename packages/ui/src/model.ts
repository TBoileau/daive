/** The rules a server checks too: nothing here draws, so that it loads without React. */
export {
  type Condition,
  type ConditionOperator,
  isWhole as conditionIsWhole,
} from "./filters/conditions.ts"
export {
  isFieldName,
  MAX_DEPTH as SCHEMA_MAX_DEPTH,
  type SchemaField,
  type SchemaType,
  schemaIsWhole,
} from "./forms/schemaTypes.ts"
export {
  added as addedToGrid,
  GRID_COLUMNS,
  type GridLeast,
  type GridPlace,
  settled as settledGrid,
} from "./templates/gridModel.ts"
