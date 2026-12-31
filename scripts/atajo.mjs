// Makes the iPhone shortcut that copies the workouts of the Apple Watch for Blood: npm run atajo
// The Shortcuts app cannot read workouts. The free Actions app can, with "Find Workout".
// The text it copies is read by src/watch.ts. Needs a Mac: Apple signs the file, which has no data of the person.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const NAME = 'Reloj a Blood'
const LIMIT = 200
const actions = []
const id = () => randomUUID().toUpperCase()

/** Adds an action, and gives its result to use in a later one. */
function add(action, params, output) {
  const uuid = id()
  actions.push({ WFWorkflowActionIdentifier: action.includes('.') && action.startsWith('com.') ? action : `is.workflow.actions.${action}`, WFWorkflowActionParameters: { UUID: uuid, ...params } })
  return { Type: 'ActionOutput', OutputUUID: uuid, OutputName: output }
}
const attach = (Value) => ({ Value, WFSerializationType: 'WFTextTokenAttachment' })
/** Text with results of other actions inside. */
function text(...parts) {
  let string = ''
  const attachmentsByRange = {}
  for (const part of parts) {
    if (typeof part !== 'string') attachmentsByRange[`{${string.length}, 1}`] = part
    string += typeof part === 'string' ? part : '\uFFFC'
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' }
}
/** A detail of the workout of this turn. */
const detail = (name, ...more) => ({
  Type: 'Variable',
  VariableName: 'Repeat Item',
  Aggrandizements: [{ Type: 'WFPropertyVariableAggrandizement', PropertyName: name, PropertyUserInfo: { WFLinkEntityContentPropertyUserInfoPropertyIdentifier: name } }, ...more],
})
const iso = { Type: 'WFDateFormatVariableAggrandizement', WFDateFormatStyle: 'Custom', WFDateFormat: "yyyy-MM-dd'T'HH:mm:ssXXXXX" }

add('comment', { WFCommentActionText: 'Copia tus últimos entrenos del Apple Watch. Después abre Blood y toca «Traer del reloj». Necesita la app gratuita Actions.' })
const found = add(
  'com.sindresorhus.Actions.WorkoutAppEntity',
  {
    AppIntentDescriptor: { TeamIdentifier: 'YG56YK5RN5', BundleIdentifier: 'com.sindresorhus.Actions', Name: 'Actions', AppIntentIdentifier: 'WorkoutAppEntity', ActionRequiresAppInstallation: true },
    // From all of them. Without this the iPhone asks which one.
    WFContentItemInputParameter: 'Library',
    WFContentItemFilter: { Value: { WFActionParameterFilterPrefix: 1, WFActionParameterFilterTemplates: [], WFContentPredicateBoundedDate: false }, WFSerializationType: 'WFContentPredicateTableTemplate' },
    WFContentItemLimitEnabled: true,
    WFContentItemLimitNumber: LIMIT,
  },
  'Workouts',
)
const GroupingIdentifier = id()
add('repeat.each', { GroupingIdentifier, WFControlFlowMode: 0, WFInput: attach(found) })
add('gettext', { WFTextActionText: text(detail('startDate', iso), ';', detail('endDate', iso), ';', detail('workoutType'), ';', detail('activeCalories'), ';', detail('totalDistance')) })
const rows = add('repeat.each', { GroupingIdentifier, WFControlFlowMode: 2 }, 'Repeat Results')
const joined = add('text.combine', { WFTextSeparator: 'New Lines', text: attach(rows) }, 'Combined Text')
const all = add('gettext', { WFTextActionText: text('blood-reloj\n', joined) }, 'Text')
add('setclipboard', { WFInput: attach(all) })
add('notification', { WFNotificationActionTitle: 'Entrenos copiados', WFNotificationActionBody: text('Abre Blood, toca el reloj de arriba y pega.'), WFNotificationActionSound: false })

const shortcut = {
  WFWorkflowActions: actions,
  WFWorkflowClientVersion: '5114.0.6.204',
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowHasOutputFallback: false,
  WFWorkflowHasShortcutInputVariables: false,
  WFWorkflowIcon: { WFWorkflowIconGlyphNumber: 59511, WFWorkflowIconStartColor: 4282601983 },
  WFWorkflowImportQuestions: [],
  WFWorkflowInputContentItemClasses: [],
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowTypes: [],
}

const folder = mkdtempSync(join(tmpdir(), 'atajo-'))
try {
  const [json, plain] = [join(folder, 'atajo.json'), join(folder, `${NAME}.shortcut`)]
  writeFileSync(json, JSON.stringify(shortcut))
  execFileSync('plutil', ['-convert', 'binary1', '-o', plain, json])
  // Signing asks a server of Apple, and now and then it fails once.
  for (let left = 3; left; left--) {
    try {
      execFileSync('shortcuts', ['sign', '--mode', 'anyone', '--input', plain, '--output', `public/${NAME}.shortcut`], { stdio: ['ignore', 'inherit', 'pipe'] })
      break
    } catch (error) {
      if (left === 1) throw error
    }
  }
  console.log(`public/${NAME}.shortcut`)
} finally {
  rmSync(folder, { recursive: true })
}
