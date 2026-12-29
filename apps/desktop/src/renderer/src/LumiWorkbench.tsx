import { estimateTask } from '../../shared/task-estimates'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { KuroCat, keyboardSkins, type KeyboardSkin } from './components/KuroCat'
import { CompanionArt, KeyboardArt } from './components/CompanionArt'
import { Icon, type IconName } from './components/Icon'
import { ReasoningDetail } from './components/ReasoningDetail'
import { companionName, companions, skins, type CompanionId, type SkinId } from '../../shared/design/catalog'
import type { CompanionMood } from '../../shared/design/companion-motion'
import { PetAvatar } from './App'
import { startVoiceCapture, type VoiceSession } from './voice-capture'
import type { ChatAnalysis, ChatReply, ChatTask, VoiceResult } from '../../shared/chat-types'
import './assets/lumi-layout.css'
import './assets/lumi-reference.css'
import './assets/lumi-workbench.css'
import './assets/lumi-pet-art.css'
import './assets/lumi-adaptive.css'
import type {PetWindowSettings,PetWindowState} from '../../shared/pet-types'
import { LumiSelect } from './components/LumiSelect'
import './components/intro.css'
import { DataPlace, GettingStarted, TrayToggle } from './components/GettingStarted'
import { nearDay, prettyDay, prettyTime } from '../../shared/design/dates'
import { walkDays } from '../../shared/design/walk-days'
import { SyncPanel } from './components/SyncPanel'
import { Card } from './components/Card'
import { dayLog } from '../../shared/activity'
import { MemoriesCard, TimelineCard, WaterCard } from './components/HomeDay'
import { RemindersPage } from './components/Reminders'
import { AISettingsPanel } from './components/AISettingsPanel'
import { PrivacyPanel } from './components/PrivacyPanel'
import type { ClearCategory } from '../../shared/privacy-types'
import { LiveBar, LiveButton, LiveStage } from './components/LiveVoice'
import { useLive } from './use-live'
import { HomeSky } from './components/HomeSky'
import type { AIMode, AIStatus } from '../../shared/ai-types'
import {publicTextEligible} from '../../shared/chat-routing'
import {ChatConsent} from './components/ChatConsent'
import { ChatTasks } from './components/ChatTasks'
import {ChatArchivePanel} from './components/ChatArchivePanel'
import {ReminderDemo} from './components/ReminderDemo'
import {ReasoningBoundary} from './components/ReasoningBoundary'
import type {ArchiveEntry} from '../../shared/archive-types'
import {routeLiveTranscript, type LiveTranscriptCursor} from './live-transcript'
import {EnvironmentOverview,EnvironmentPanel,useEnvironment} from './components/EnvironmentPanel'

import { Planner, type PlanView } from './components/Planner'
import { Journal } from './components/Journal'
import { DayGallery, LifePanel, PhotoStack, useAlbum } from './components/Life'
import { moodEmoji } from '../../shared/life'
import { SmartPlan, GrowthPanel, Insights, useHistoryDetails, useGrowth } from './components/DailyTools'
import { growthLedger, growthAccessories } from '../../shared/history'
import { DailyTimeline, useActivities } from './components/Activity'
import { FocusClock, TaskCheck, TaskBoard, remainingSeconds, type FocusAction, type Workflow } from './components/Productivity'
import './assets/lumi-refined.css'
import './assets/lumi-skins.css'
import './assets/lumi-u6.css'
import '../../shared/design/tokens.css'
import '../../shared/design/fonts.css'
import './assets/lumi-unified.css'
import './assets/lumi-home.css'

type Page = 'focus' | 'home' | 'calendar' | 'tasks' | 'life' | 'journal' | 'reminders' | 'reasoning' | 'chat' | 'characters' | 'style'
type Character = CompanionId
type Mode = 'panel' | 'pet'
type Skin = SkinId
type MonthView = 'month' | 'week' | 'agenda' | 'timeline' | 'life'
type Priority = 'Low' | 'Medium' | 'High' | 'Very High'
type TaskRecord = {
  id: string; title: string; dueAt: string; importance: number; workloadHours: number
  status: 'pending' | 'completed'; createdAt: string; remindMinutes: number; reminderOffsets?: number[]
  demo?: boolean
  priority?: Priority
  completedAt?: string
  inProgress?: boolean
}
type Decision = {
  priority: Priority; score: number; explanation: string
  activatedRules: { ruleId: string; strength: number; consequent: Priority }[]
  inputs: { deadline: Record<string, number>; importance: Record<string, number>; workload: Record<string, number> }
}
type Preview = { ok: true; previewId: string; preview: { decision: Decision; draft: TaskDraft; conflicts?: {title:string;message:string}[] } } | { ok: false; issues: { ruleId: string; message: string }[] }
type TaskDraft = { title: string; dueAt: string; importance: number; workloadHours: number }
type UserPreferences = { notificationsEnabled: boolean; quietHoursEnabled: boolean; quietHoursStart: string; quietHoursEnd: string; defaultReminderMinutes: number; contextualReminders: boolean; focusUntil: string|null; focusSeconds?:number; focusPausedSeconds?:number|null; autoCreateVoice: boolean; speakReplies: boolean }
const defaultPreferences: UserPreferences = { notificationsEnabled: true, quietHoursEnabled: false, quietHoursStart: '22:00', quietHoursEnd: '08:00', defaultReminderMinutes: 60, contextualReminders: true, focusUntil: null, autoCreateVoice: false, speakReplies: false }
type Message = { id: number; who: 'user' | 'lumi'; text: string; summary?: string; tasks?: ChatTask[]; analysis?: ChatAnalysis[]; voice?: VoiceResult; model?: string; liveInterrupted?: boolean }
type PetActivity = 'Idle'|'Listening'|'Thinking'|'Speaking'|'Reminder'
const reminderOptions = [-1,0,10,30,60,120,180,1440]
const reminderLabel = (minutes:number):string => minutes===-1?'At scheduled time':minutes===0?'Off':minutes===60?'1 hour':minutes===120?'2 hours':minutes===180?'3 hours':minutes===1440?'1 day':minutes+' min'

const pages: { id: Page; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'tasks', label: 'Tasks', icon: 'check' },
  { id: 'focus', label: 'Focus', icon: 'clock' },
  { id: 'life', label: 'Life', icon: 'image' },
  { id: 'journal', label: 'Journal', icon: 'letter' },
  { id: 'reminders', label: 'Reminders', icon: 'bell' },
  { id: 'reasoning', label: 'Reasoning', icon: 'sparkle' },
  { id: 'characters', label: 'Characters', icon: 'bunny' },
  { id: 'style', label: 'Settings', icon: 'settings' }
]
const characterIds = companions.map(c => c.id)

const dayKey = (date: Date): string => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')
].join('-')
const dayOf = (iso: string): string => dayKey(new Date(iso))
const localInput = (date: Date): string => dayKey(date) + 'T' +
  String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
const errorText = (error: unknown): string => error instanceof Error ? error.message : 'Something went wrong.'
const priorityOf = (task: TaskRecord): Priority =>
  task.priority ?? (task.importance >= 5 ? 'Very High' : task.importance >= 4 ? 'High' : task.importance >= 3 ? 'Medium' : 'Low')

function CloudCharacter(): React.JSX.Element {
  return <svg className="l3-cloud-char" viewBox="0 0 280 250" role="img" aria-label="Mochi the soft cloud companion">
    <ellipse cx="143" cy="224" rx="100" ry="14" fill="#bbb0e7" opacity=".35"/>
    <path d="M65 165Q33 154 37 125Q38 97 71 93Q65 61 92 46Q117 29 140 51Q171 18 200 47Q216 65 211 88Q250 95 244 137Q256 160 232 181Q219 208 181 205Q149 230 113 204Q74 217 65 165Z" fill="#fffbfa" stroke="#7d70b9" strokeWidth="7" strokeLinejoin="round"/>
    <path d="M53 145Q69 165 92 153M159 54Q189 46 199 70" stroke="#e9dbff" strokeWidth="12" strokeLinecap="round" fill="none"/>
    <ellipse cx="93" cy="157" rx="15" ry="9" fill="#ffc1dd"/>
    <ellipse cx="201" cy="157" rx="15" ry="9" fill="#ffc1dd"/>
    <ellipse cx="112" cy="142" rx="7" ry="12" fill="#443866"/>
    <ellipse cx="174" cy="142" rx="7" ry="12" fill="#443866"/>
    <path d="M136 155q8 12 17 0" stroke="#443866" strokeWidth="6" strokeLinecap="round" fill="none"/>
    <path d="m207 56 9-16 9 16 18 8-18 8-9 18-9-18-17-8z" fill="#ffe3a4" stroke="#8276bb" strokeWidth="4"/>
  </svg>
}
function CatCharacter(): React.JSX.Element {
  return <svg className="l3-cat-char" viewBox="0 0 350 330" role="img" aria-label="Black cat companion portrait">
    <defs>
      <linearGradient id="cat-fur-v3" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#41404d"/><stop offset="1" stopColor="#292732"/></linearGradient>
      <linearGradient id="cat-pillow-v3" x1="0" y1="0" x2=".4" y2="1"><stop stopColor="#f0dfff"/><stop offset=".55" stopColor="#d6bbfb"/><stop offset="1" stopColor="#b2a0ee"/></linearGradient>
      <linearGradient id="cat-ear-v3" x2=".3" y2="1"><stop stopColor="#fbd2e0"/><stop offset="1" stopColor="#df92b5"/></linearGradient>
    </defs>
    <path d="M19 262C25 242 48 238 68 235C76 216 96 213 116 220C130 203 161 211 180 215C205 204 229 213 242 230C274 225 299 239 309 255C333 272 328 295 299 303C242 317 92 319 42 304C19 297 5 279 19 262Z" fill="url(#cat-pillow-v3)" stroke="#8370c5" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M29 276Q65 290 99 278Q130 297 163 287Q201 301 232 283Q270 300 313 277" fill="none" stroke="#c2a8f0" strokeWidth="8" strokeLinecap="round" opacity=".65"/>
    <path d="M235 254Q275 257 291 221Q306 194 313 178Q325 154 312 143Q299 132 283 148Q269 167 260 191Q252 217 225 222" fill="url(#cat-fur-v3)" stroke="#35303e" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M109 180Q96 210 104 242Q98 268 116 277Q133 286 151 269Q165 289 184 277Q204 288 224 272Q240 269 248 247Q254 213 229 182Z" fill="url(#cat-fur-v3)" stroke="#36323f" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M139 218Q131 248 139 272M191 216Q195 246 188 273M220 227Q220 251 210 273" fill="none" stroke="#262632" strokeWidth="4" strokeLinecap="round"/>
    <path d="M88 112Q85 74 101 25Q106 10 119 24L155 62Q181 55 213 65L247 34Q263 20 267 42Q278 85 265 117Q282 148 263 174Q243 202 184 201Q124 202 96 177Q69 154 88 112Z" fill="url(#cat-fur-v3)" stroke="#34303e" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M103 88Q104 57 112 36L145 68Z" fill="url(#cat-ear-v3)"/><path d="M225 72L255 45Q261 66 259 99Z" fill="url(#cat-ear-v3)"/>
    <path d="M108 106Q113 97 124 96M235 97Q246 99 251 111" fill="none" stroke="#625965" strokeWidth="3" opacity=".5" strokeLinecap="round"/>
    <path d="M144 118Q128 131 140 151Q147 157 149 149Q141 137 150 121Z" fill="#ffe49a"/><path d="M218 120Q234 135 222 153Q215 158 212 150Q221 136 212 122Z" fill="#ffe49a"/>
    <path d="M171 151Q173 157 178 154Q182 148 185 154Q190 160 194 152" stroke="#f5b1d0" strokeWidth="4" strokeLinecap="round" fill="none"/>
    <path d="M105 144l16 4m-20 8 18 1m119-9 16-5m-16 13 16 1" stroke="#f4b3cc" strokeWidth="3.8" strokeLinecap="round"/>
    <path d="M139 193Q180 207 220 193" stroke="#b39af5" strokeWidth="9" fill="none" strokeLinecap="round"/>
    <path d="m180 197 5 10 12 2-8 8 1 11-10-5-10 5 2-11-9-8 12-2Z" fill="#ffe9a6" stroke="#ae91c9" strokeWidth="2.7" strokeLinejoin="round"/>
    <path d="m47 115 4 11 12 4-12 4-4 12-4-12-11-4 11-4Z M297 56l4 10 10 4-10 4-4 11-4-11-11-4 11-4Z" fill="#ffe8ae" stroke="#b09ad6" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m61 57 14 16m-22 1 15 10m-19 6 15 3" fill="none" stroke="#f7d373" strokeWidth="5" strokeLinecap="round"/>
  </svg>
}

function Portrait({ character, mood = 'happy', live = false, signal = 0 }: { character: Character; mood?: CompanionMood; live?: boolean; signal?: number }): React.JSX.Element {
  return <CompanionArt character={character} mood={mood} live={live} signal={signal} fallback={character==='cloud'?<CloudCharacter/>:character==='rabbit'?<PetAvatar mood="happy" onPet={()=>undefined}/>:<CatCharacter/>}/>
}

const taskIcon = (title: string): IconName => {
  const label = title.toLowerCase()
  return /water|drink|hydrate/.test(label) ? 'droplet' : /meet|appointment|call|session/.test(label) ? 'users' : /revise|study|exam|midterm|quiz|read/.test(label) ? 'book' : 'calendar'
}
function FocusRow({ task, onCheck, onWhy, onEdit }: {
  task: TaskRecord; onCheck: (task: TaskRecord) => void; onWhy?: (task: TaskRecord) => void; onEdit?: (task: TaskRecord) => void
}): React.JSX.Element {
  const priority = priorityOf(task)
  const isToday = dayOf(task.dueAt) === dayKey(new Date())
  return <div className={'l3-focus-row' + (task.status === 'completed' ? ' completed' : '')} onClick={e=>{if(!(e.target as Element).closest('button'))onEdit?.(task)}}>
    <TaskCheck task={task} className="l3-focus-check" onCheck={() => onCheck(task)}/>
    <div className="l3-focus-copy">
      <strong>{task.title}</strong>
      <span><Icon name={taskIcon(task.title)} size={13}/>{(isToday ? 'Today' : prettyDay(new Date(task.dueAt))) + ' · ' + prettyTime(task.dueAt)}{task.inProgress ? ' · In progress' : ''}{task.demo ? ' · Sample' : ''}</span>
    </div>
    <div className="l3-focus-actions">
      {task.status === 'pending' && dayOf(task.dueAt) < dayKey(new Date()) && <small className="task-overdue">Overdue</small>}
      <span className={'l3-priority p-' + priority.toLowerCase().replace(' ', '-')}>{priority}</span>
      {onWhy && !task.demo && <button className="l3-focus-why" type="button" onClick={() => onWhy(task)} title="Why this priority?" aria-label={'Explain '+task.title}><Icon name="bulb" size={16}/></button>}
    </div>
  </div>
}

function MiniTask({ task, onCheck, onWhy, onEdit, compact = false }: {
  task: TaskRecord; onCheck: (task: TaskRecord) => void; onWhy?: (task: TaskRecord) => void; onEdit?: (task: TaskRecord) => void; compact?: boolean
}): React.JSX.Element {
  return <div className={'l3-task-row' + (task.status === 'completed' ? ' is-done' : '') + (compact ? ' compact' : '')} onClick={e=>{if(!(e.target as Element).closest('button'))onEdit?.(task)}}>
    <TaskCheck task={task} className="l3-check" onCheck={() => onCheck(task)}/>
    <div className="l3-task-info"><strong>{task.title}</strong><small><Icon name={taskIcon(task.title)} size={13}/>{dayOf(task.dueAt)===dayKey(new Date())?'Today':prettyDay(new Date(task.dueAt))} · {prettyTime(task.dueAt)}{task.demo ? ' · Sample' : ''}{task.inProgress?' · In progress':''}</small></div>
    <span className={'l3-priority p-' + priorityOf(task).toLowerCase().replace(' ', '-')}>{priorityOf(task)}</span>
    {onEdit && !task.demo && <button type="button" className="l3-mini-icon" aria-label={'Edit '+task.title} title="Edit task" onClick={() => onEdit(task)}><Icon name="edit" size={16}/></button>}
    {onWhy && !task.demo && <button type="button" className="l3-mini-icon" aria-label={'Explain ' + task.title} title="Why this priority?" onClick={() => onWhy(task)}><Icon name="bulb" size={16}/></button>}
  </div>
}

const MenuTick=({on}:{on:boolean}):React.JSX.Element=><span className="l3-menu-tick">{on&&<Icon name="tick" size={13} strokeWidth={2.8}/>}</span>

export default function LumiWorkbench(): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('panel')
  const [intro,setIntro]=useState(()=>!localStorage.getItem('lumi-ui-skin')&&!localStorage.getItem('lumi-intro-dismissed'))
  const [skin,setSkin]=useState<Skin>(()=>{const saved=localStorage.getItem('lumi-ui-skin');return skins.some(item=>item.id===saved)?saved as Skin:'refined'})
  useEffect(()=>{localStorage.setItem('lumi-ui-skin',skin)},[skin])
  const [petMenu, setPetMenu] = useState(false)
  const [petMenuTab,setPetMenuTab] = useState<'main'|'companion'|'accessories'|'resize'>('main')
  const [petState,setPetState]=useState<PetWindowSettings>(()=>{try{return JSON.parse(localStorage.getItem('lumi-pet-window')||'{}')}catch{return {}}})
  const [quickPet,setQuickPet]=useState<'chat'|'reminder'|null>(null)
  const [showKeyboard,setShowKeyboard]=useState(()=>localStorage.getItem('lumi-show-keyboard')!=='false')
  const [showMouse,setShowMouse]=useState(()=>localStorage.getItem('lumi-show-mouse')!=='false')
  const [homePetShown,setHomePetShown]=useState(()=>localStorage.getItem('lumi-home-companion')!=='false')
  useEffect(()=>localStorage.setItem('lumi-home-companion',String(homePetShown)),[homePetShown])
  const portraitDrag=useRef(false)
  const pointerDrag=useRef<{id:number;x:number;y:number;lastX:number;kind:'move'|'resize';edge:string;started:boolean;click:'dock'|'pet'|null}|null>(null)
  const swallowPetClick=useRef(false)
  const openPetMenu=()=>{setPetMenuTab('main');setPetMenu(true)}
  const closePetMenu=()=>{setPetMenu(false);setPetMenuTab('main')}
  const modeTransition = useRef(false)
  const [maximized, setMaximized] = useState(false)
  const [page, setPage] = useState<Page>('home')
  const [character, setCharacter] = useState<Character>(() => (localStorage.getItem('lumi-character') as Character) || 'kurocat')
  const [keyboard,setKeyboard]=useState<KeyboardSkin>(()=>{const saved=localStorage.getItem('lumi-keyboard');return keyboardSkins.some(k=>k.id===saved)?saved as KeyboardSkin:'lavender'})
  const [followTyping,setFollowTyping]=useState(()=>localStorage.getItem('lumi-follow-typing')!=='false')
  const [movieMode, setMovieMode] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [showExamples, setShowExamples] = useState(false)
  const [selectedDay, setSelectedDay] = useState(dayKey(new Date()))
  const [monthDate, setMonthDate] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [view, setView] = useState<MonthView>('month')
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all')
  const [taskView,setTaskView]=useState<'list'|'board'|PlanView>('list')
  const [taskSearch, setTaskSearch] = useState('')
  const [taskSort, setTaskSort] = useState<'due' | 'priority' | 'created'>('due')
  const [modalOpen, setModalOpen] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftDate, setDraftDate] = useState('')
  const [draftImportance, setDraftImportance] = useState('3')
  const [draftWorkload, setDraftWorkload] = useState('2')
  const [draftReminders, setDraftReminders] = useState<number[]>([60])
  const [reminderChoice,setReminderChoice]=useState('60')
  const [customLead,setCustomLead]=useState('45')
  const [customUnit,setCustomUnit]=useState('1')
  const [manualEstimate,setManualEstimate]=useState(false)
  const [exactReminder,setExactReminder]=useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences)
  const [savingPreferences, setSavingPreferences] = useState(false)
  const [unsavedPreferences, setUnsavedPreferences] = useState(false)
  const mainArea = useRef<HTMLElement>(null)
  const [loading, setLoading] = useState(false)
  const [alert, setAlert] = useState('')
  const alertDone = /^(Task (updated|created|deleted)|Preferences saved)/.test(alert)
  // Good news leaves by itself; problems and reminders stay until they are read.
  useEffect(() => { if (!alertDone) return; const timer = window.setTimeout(() => setAlert(''), 6000); return () => window.clearTimeout(timer) }, [alert, alertDone])
  const [journalNotice,setJournalNotice]=useState(0)
  useEffect(()=>{if(!journalNotice)return;const t=window.setTimeout(()=>setJournalNotice(0),2400);return ()=>window.clearTimeout(t)},[journalNotice])
  const [selectedReasoning, setSelectedReasoning] = useState<string | null>(null)
  const [reason, setReason] = useState<Decision | null>(null)
  const [reminderContext,setReminderContext]=useState<{current:{action:string;rule:string;explanation:string};delivered:{context:{action:string;rule:string;explanation:string};at:string}[]}|null>(null)
  const [chatInput, setChatInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([{ id: 1, who: 'lumi', text: "Hi! I'm LUMI. What would you like to work on today? ✨" }])
  const [liveFrom,setLiveFrom]=useState(0)

  const [aiStatus,setAIStatus]=useState<AIStatus|null>(null)
  const smartMode=aiStatus?.settings.mode!=='offline'
  const cloudApproved=smartMode&&!!aiStatus?.publicSession
  const [modeBusy,setModeBusy]=useState(false)
  const [chatConsent,setChatConsent]=useState(false)
  const [showArchive,setShowArchive]=useState(false)
  const [settingsTab,setSettingsTab]=useState<'general'|'privacy'>('general')
  const [privacyRefresh,setPrivacyRefresh]=useState(0)
  const pendingSmartSend=useRef<{text:string;voice?:VoiceResult}|null>(null)
  const liveCursor=useRef<LiveTranscriptCursor>({})
  const [streamText,setStreamText]=useState('')
  useEffect(()=>window.api.onChatDelta(text=>setStreamText(text)),[])
  const setPublicChat=async(enabled:boolean):Promise<boolean>=>{
    if(modeBusy)return false;setModeBusy(true);try{setAIStatus(await window.api.aiPublicSession(enabled));setVoiceError('');return true}catch(e){setVoiceError(errorText(e));return false}finally{setModeBusy(false)}
  }
  const changeAIMode=async(next:AIMode):Promise<void>=>{
    if(!aiStatus||modeBusy||next===aiStatus.settings.mode)return
    setModeBusy(true);setVoiceError('');setChatConsent(false)
    try{const status=await window.api.aiSaveSettings({...aiStatus.settings,mode:next});setAIStatus(status);stopSpeaking()}catch(e){setVoiceError(errorText(e))}finally{setModeBusy(false)}
  }
  const [voiceDraft,setVoiceDraft]=useState<VoiceResult|undefined>(undefined)
  const audioRef=useRef<HTMLAudioElement|null>(null)
  const audioUrl=useRef<string|null>(null)
  const [chatBusy, setChatBusy] = useState(false)
  const [chatPending, setChatPending] = useState(false)
  const [chatConfirmable,setChatConfirmable]=useState(false)
  const [undoAvailable, setUndoAvailable] = useState(false)
  const [voiceState, setVoiceState] = useState<'idle'|'starting'|'listening'|'transcribing'>('idle')
  const [voiceLevel,setVoiceLevel] = useState(0)
  const [voiceLanguage,setVoiceLanguage] = useState<'auto'|'en'|'zh'>('auto')
  const [voiceError,setVoiceError] = useState('')
  const [models,setModels] = useState({voice:false,chat:false,chatRunning:false,tts:false})
  const [petActivity,setPetActivity] = useState<PetActivity>('Idle')
  const [reactionSignal,setReactionSignal] = useState(0)
  const [reasoningTab,setReasoningTab]=useState<'task'|'environment'|'demo'>('task')
  const reasoningRequest=useRef(0)
  const environment=useEnvironment(()=>setReactionSignal(v=>v+1))
  const [petReminder,setPetReminder] = useState('')
  const voiceSession = useRef<VoiceSession|null>(null)
  const voiceGeneration = useRef(0)
  const busyRef=useRef(false)
  const messageCounter=useRef(2)
  const chatEnd=useRef<HTMLDivElement|null>(null)
  const homeChatThread=useRef<HTMLDivElement|null>(null)
  const homePet=useRef<HTMLDivElement|null>(null),petSpot=useRef<{x:number;y:number;w:number}|null>(null)
  const onLiveTranscript=(event:Parameters<typeof routeLiveTranscript>[1]):void=>{const change=routeLiveTranscript(liveCursor.current,event,()=>messageCounter.current++);liveCursor.current=change.cursor;setMessages(current=>change.update(current))}
  const live=useLive({allowed:smartMode&&!!(aiStatus?.hasKey||aiStatus?.managedAvailable),onWords:onLiveTranscript,onActivity:setPetActivity,onChange:active=>{
    if(active){setLiveFrom(messageCounter.current);setVoiceError('');stopSpeaking()}
    setPetActivity(active?'Listening':'Idle')
    if(!active)void window.api.aiStatus().then(setAIStatus).catch(()=>undefined)
  }})
  const liveActive=live.state!=='idle'
  const reminderTimeout=useRef<number|undefined>(undefined)
  const speechGeneration=useRef(0)
  const stopSpeaking=():void=>{audioRef.current?.pause();audioRef.current=null;if(audioUrl.current){URL.revokeObjectURL(audioUrl.current);audioUrl.current=null}speechGeneration.current++;window.speechSynthesis?.cancel();void window.api?.stopVoice().catch(()=>undefined);setPetActivity(old=>old==='Speaking'?'Idle':old)}
  const speak=(text:string,cloud=false):void=>{
    stopSpeaking()
    const generation=++speechGeneration.current
    setPetActivity('Speaking')
    const local=()=>window.api.speakVoice(text.slice(0,900),/[\u3400-\u9fff]/.test(text)?'zh':'en')
    const play=async(bytes:Uint8Array):Promise<void>=>{const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'audio/wav'}));audioUrl.current=url;const audio=new Audio(url);audioRef.current=audio;audio.onended=()=>{if(generation===speechGeneration.current)stopSpeaking()};try{await audio.play();if(generation===speechGeneration.current){setVoiceError('');audio.onerror=()=>{if(generation===speechGeneration.current){stopSpeaking();setVoiceError('Audio playback was interrupted.')}}}}catch(error){if(audioRef.current===audio){audio.pause();audioRef.current=null;URL.revokeObjectURL(url);if(audioUrl.current===url)audioUrl.current=null}throw error}}
    const run=async():Promise<void>=>{
      if(cloud){
        try{
          const bytes=await window.api.aiSpeech(text.slice(0,900))
          if(generation!==speechGeneration.current)return
          if(bytes){await play(bytes);void window.api.aiStatus().then(setAIStatus);return}
        }catch{if(generation===speechGeneration.current)setVoiceError('Cloud voice unavailable; using local speech.')}
      }
      if(generation!==speechGeneration.current)return
      try{const bytes=await window.api.synthesizeLocalVoice(text.slice(0,900));if(generation!==speechGeneration.current)return;if(bytes){await play(bytes);return}}catch{if(generation!==speechGeneration.current)return}
      try{await local();if(generation===speechGeneration.current)setVoiceError('')}catch(error){if(generation===speechGeneration.current)setVoiceError('Speech reply unavailable: '+errorText(error))}
      finally{if(generation===speechGeneration.current)setPetActivity(old=>old==='Speaking'?'Idle':old)}
    }
    void run()
  }
  const cancelVoice=():void=>{
    voiceGeneration.current++;voiceSession.current?.cancel();voiceSession.current=null;setVoiceState('idle');setVoiceLevel(0);setPetActivity('Idle')
  }
  useEffect(()=>{
    void window.api?.localModelStatus().then(setModels).catch(()=>undefined)
    void window.api?.aiStatus().then(setAIStatus).catch(()=>undefined)
    return ()=>{voiceGeneration.current++;voiceSession.current?.cancel();speechGeneration.current++;void window.api?.stopVoice().catch(()=>undefined);window.clearTimeout(reminderTimeout.current)}
  },[])
  useEffect(()=>{
    const end=chatEnd.current,answer=end?.previousElementSibling as HTMLElement|null|undefined
    if(quickPet==='chat'&&end&&answer&&answer.offsetHeight>(end.parentElement?.clientHeight??0))answer.scrollIntoView({block:'start',behavior:'smooth'})
    else if(page==='chat'||quickPet==='chat')end?.scrollIntoView({block:'end',behavior:'smooth'})
    else if(page==='home'&&homeChatThread.current){const feed=homeChatThread.current;feed.scrollTop=feed.scrollHeight}
  },[messages,chatBusy,page,streamText,quickPet,liveActive])
  useEffect(()=>{const listener=()=>{void refresh()};window.addEventListener('lumi-sync-complete',listener);let last=0;const off=window.api.onLifeSyncStatus(s=>{if(s.lastSuccess&&s.lastSuccess!==last){last=s.lastSuccess;window.dispatchEvent(new Event('lumi-sync-complete'))}});return()=>{off();window.removeEventListener('lumi-sync-complete',listener)}},[])
  const refresh = async (): Promise<void> => {
    if (!window.api?.cognitiveListTasks) return
    try { setTasks(await window.api.cognitiveListTasks() as TaskRecord[]) }
    catch (e) { setAlert('Could not read tasks: ' + errorText(e)) }
  }
  useEffect(() => {
    if (!window.api?.cognitiveListTasks) return
    void window.api.cognitiveListTasks().then(rows => setTasks(rows as TaskRecord[]))
      .catch(error => setAlert('Could not read tasks: ' + errorText(error)))
  }, [])
  useEffect(() => {
    if (!window.api?.cognitiveGetPreferences) return
    void window.api.cognitiveGetPreferences()
      .then(value => setPreferences(value as UserPreferences))
      .catch(error => setAlert('Could not load preferences: ' + errorText(error)))
    return window.api.onReminderFired?.(task => {
      setAlert('🔔 Reminder: ' + task.title + (task.explanation ? ' · '+task.explanation : ''))
      if(!task.silent)window.api?.petExpand();setPetReminder(task.title);setPetActivity('Reminder');setReactionSignal(v=>v+1)
      window.clearTimeout(reminderTimeout.current);reminderTimeout.current=window.setTimeout(()=>{setPetActivity('Idle');setPetReminder('')},12000)
      void refresh()
    })
  }, [])
  useEffect(() => {
    let timer: number
    const syncClock = (): void => {
      window.clearTimeout(timer)
      const current = new Date()
      setNow(current)
      timer = window.setTimeout(syncClock, 60_000 - current.getTime() % 60_000)
    }
    syncClock()
    window.addEventListener('focus', syncClock)
    document.addEventListener('visibilitychange', syncClock)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', syncClock)
      document.removeEventListener('visibilitychange', syncClock)
    }
  }, [])
  useEffect(()=>window.api?.onPetState((s:PetWindowState)=>{setPetState(s);if(!s.dragging)localStorage.setItem('lumi-pet-window',JSON.stringify({...s,collapsed:false,quick:false,dockPreview:null,dragging:false}))}),[])
  useEffect(()=>{localStorage.setItem('lumi-show-keyboard',String(showKeyboard));localStorage.setItem('lumi-show-mouse',String(showMouse))},[showKeyboard,showMouse])
  useEffect(()=>{if(mode==='pet')window.api?.petHold(petMenu||!!quickPet)},[mode,petMenu,quickPet])
  useEffect(()=>{if(mode==='pet'&&quickPet==='reminder'&&!modalOpen){setQuickPet(null);void window.api?.petQuick(false)}},[mode,quickPet,modalOpen])
  useEffect(()=>{if(mode!=='pet'||petState.collapsed||quickPet)return;const wheel=(e:WheelEvent)=>{if(e.ctrlKey){e.preventDefault();window.api?.petSize((petState.size??100)+(e.deltaY<0?5:-5))}};window.addEventListener('wheel',wheel,{passive:false});return()=>window.removeEventListener('wheel',wheel)},[mode,petState.size,petState.collapsed,quickPet])
  useEffect(() => { localStorage.setItem('lumi-character', character) }, [character])
  useEffect(() => { localStorage.setItem('lumi-keyboard',keyboard) },[keyboard])
  useEffect(()=>{localStorage.setItem('lumi-follow-typing',String(followTyping));void window.api?.setKeyboardFollow(followTyping).catch(error=>console.error('Keyboard reaction setting',error))},[followTyping])

  const examples = useMemo<TaskRecord[]>(() => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0)
    const make = (id: string, label: string, offset: number, h: number, importance: number): TaskRecord => ({
      id, title: label, dueAt: new Date(date.getTime() + offset * 86_400_000 + h * 3_600_000).toISOString(),
      importance, workloadHours: 2, status: 'pending', remindMinutes: 60, createdAt: '', demo: true
    })
    return [
      make('sample1', 'Finish ML assignment', 0, 23, 5),
      make('sample2', 'Team meeting', 0, 14, 3),
      make('sample3', 'Revise for midterm', 1, 16, 4),
      make('sample4', 'Drink water', 0, 21, 1),
      make('sample5', 'Project milestone', 3, 10, 4),
      make('sample6', 'Quiz preparation', 8, 17, 3)
    ]
  }, [now.getFullYear(), now.getMonth(), now.getDate()])

  const visibleTasks = useMemo(() => tasks.length === 0 && showExamples ? examples : tasks, [tasks, showExamples, examples])
  const sorted = useMemo(() => [...visibleTasks].sort((a,b) => a.dueAt.localeCompare(b.dueAt)), [visibleTasks])
  const upcomingReminders=sorted.filter(t=>t.status==='pending').flatMap(t=>(t.reminderOffsets??(t.remindMinutes===0?[]:[t.remindMinutes])).map(n=>({task:t,at:new Date(Date.parse(t.dueAt)-Math.max(n,0)*60000).toISOString(),n}))).filter(r=>Date.parse(r.at)>=now.getTime()).sort((a,b)=>a.at.localeCompare(b.at))
  const upcoming = sorted.filter(task => task.status === 'pending' && Date.parse(task.dueAt) >= now.getTime()).slice(0, 5)
  const today = dayKey(now)
  const lastCalendarDay=useRef(today)
  useEffect(()=>{
    if(lastCalendarDay.current!==today && selectedDay===lastCalendarDay.current){
      setSelectedDay(today)
      const current=new Date(today+'T12:00')
      setMonthDate(new Date(current.getFullYear(),current.getMonth(),1))
    }
    lastCalendarDay.current=today
  },[today,selectedDay])
  // Life is the calendar with photos. It is a page of its own in the menu, as on the web.
  const shownView: MonthView = page==='life' ? 'life' : view
  const chooseView = (next: MonthView): void => { if(next==='life')showPage('life');else{setView(next);showPage('calendar')} }
  // The journal keeps its own day, so a letter with unsaved words is not swapped by a click in the calendar.
  const [letterDay,setLetterDay]=useState(today)
  const [letterDirty,setLetterDirty]=useState(false)
  const openLetterOf = (day: string): void => { if(!letterDirty)setLetterDay(day);showPage('journal') }
  const [galleryOpen,setGalleryOpen]=useState<{day:string;x:number;y:number}>()
  const activityLog=useActivities(page==='home'||page==='characters'||mode==='pet'||page==='life'||page==='journal'||(page==='calendar'&&view==='timeline'))
  const history=useHistoryDetails(page==='home'||page==='characters'||mode==='pet')
  const growth=useGrowth()
  const historyData=useMemo(()=>({tasks,activities:activityLog.entries,habits:history.habits,journals:history.journals}),[tasks,activityLog.entries,history.habits,history.journals])
  const waterToday=dayLog(activityLog.entries,today,activityLog.clock)
  const growthScore=useMemo(()=>growthLedger(historyData,growth.value.checkins,now.getTime()),[historyData,growth.value.checkins,now])
  const charm=growth.value.enabled?growthAccessories.find(a=>a.id===growth.value.accessory&&a.points<=growthScore.points)?.symbol:undefined
  const growthNext=growthAccessories.find(a=>a.points>growthScore.points)
  const [dailyTool,setDailyTool]=useState<'plan'|'growth'|'insights'|null>(null)
  // Readings come first while a sensor or the simulation is running; otherwise the card waits at the end of Home.
  const environmentInUse=environment.status!=='disconnected'||environment.mode==='simulation'
  const [growthPulse,setGrowthPulse]=useState(0)
  const growthPrevious=useRef<number|null>(null)
  useEffect(()=>{if(!history.ready||activityLog.busy)return;const previous=growthPrevious.current;growthPrevious.current=growthScore.points;if(previous!==null&&growthScore.points>previous&&growth.value.enabled&&growth.value.animate){setGrowthPulse(v=>v+1);setReactionSignal(v=>v+1)}},[history.ready,activityLog.busy,growthScore.points,growth.value.enabled,growth.value.animate])
  const focus = sorted.filter(task => task.status === 'pending'
    ? dayOf(task.dueAt) <= today
    : dayOf(task.completedAt ?? task.dueAt) === today)
  const finishedCount = focus.filter(task => task.status === 'completed').length
  const earlier = focus.filter(task => task.status === 'pending' && dayOf(task.dueAt) < today)
  const dueToday = focus.filter(task => !earlier.includes(task))
  const [showEarlier,setShowEarlier]=useState(false)
  const [picking,setPicking]=useState(false)
  const pickerBox=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!picking)return
    const away=(event:PointerEvent):void=>{if(!pickerBox.current?.contains(event.target as Node))setPicking(false)}
    const escape=(event:KeyboardEvent):void=>{if(event.key==='Escape')setPicking(false)}
    document.addEventListener('pointerdown',away);document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',escape)}
  },[picking])
  const dayTasks = sorted.filter(task => dayOf(task.dueAt) === selectedDay)
  const taskList = useMemo(() => {
    const text = taskSearch.trim().toLocaleLowerCase()
    const result = sorted.filter(t => (filter === 'all' || t.status === filter) && t.title.toLocaleLowerCase().includes(text))
    if (taskSort === 'priority') {
      const priorityRank: Record<Priority, number> = { 'Very High': 4, High: 3, Medium: 2, Low: 1 }
      result.sort((a,b) => priorityRank[priorityOf(b)] - priorityRank[priorityOf(a)] || a.dueAt.localeCompare(b.dueAt))
    } else if (taskSort === 'created') {
      result.sort((a,b) => b.createdAt.localeCompare(a.createdAt))
    }
    return result
  }, [sorted, filter, taskSearch, taskSort])
  const calendarDays = useMemo(() => {
    const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
    start.setDate(start.getDate() - start.getDay())
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
    const days = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()
    const count = Math.ceil((first.getDay() + days) / 7) * 7
    return Array.from({ length: count }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [monthDate])
  const album=useAlbum(page==='calendar'||page==='life',dayKey(calendarDays[0]),dayKey(calendarDays[calendarDays.length-1]),page==='life')
  const todayAlbum=useAlbum(page==='home',today,today)
  const letterAlbum=useAlbum(page==='journal'||letterDirty,letterDay,letterDay)
  const weekDays = useMemo(() => {
    const first = new Date(selectedDay + 'T12:00:00')
    first.setDate(first.getDate() - first.getDay())
    return Array.from({ length: 7 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i))
  }, [selectedDay])
  const monthLabel = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  // Eight border hit targets share the same main-process resize session.
  // Screen coordinates prevent a moving left/top border from producing relative-position jitter.
  const resizeStart = (event: ReactPointerEvent<HTMLDivElement>, edge: string): void => {
    if (maximized || !window.api?.resizeEdgeStart) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    window.api.resizeEdgeStart(edge, event.screenX, event.screenY)
  }
  const resizeMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!window.api?.resizeEdgeMove || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    if (event.buttons === 0) {
      window.api.resizeEdgeEnd()
      event.currentTarget.releasePointerCapture(event.pointerId)
      return
    }
    window.api.resizeEdgeMove(event.screenX, event.screenY)
  }
  const resizeEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    window.api?.resizeEdgeEnd()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const toggleMaximize = async (): Promise<void> => {
    if (window.api?.toggleMaximize) setMaximized(await window.api.toggleMaximize())
  }
  const changeMode = (target: Mode, drop=false): void => {
    if (target === mode || modeTransition.current) return
    modeTransition.current = true
    void (async () => {
      try {
        const result=drop?await window.api?.petDrop(followTyping,petState):await window.api?.setWindowMode(target,followTyping,petState)
        if(drop&&!result)return
        closePetMenu();setQuickPet(null);setChatConsent(false);pendingSmartSend.current=null
        if(voiceState!=='idle')cancelVoice()
        live.talk.stop()
        setMaximized(target==='panel'&&result===true)
        setMode(target)
      } catch (error) {
        setAlert('Unable to switch window: '+errorText(error))
      } finally { modeTransition.current = false }
    })()
  }
  const openQuickPet=async(kind:'chat'|'reminder')=>{
    if(!await window.api?.petQuick(true,kind))return
    closePetMenu();setQuickPet(kind)
    if(kind==='reminder')openTask(dayKey(now))
  }
  const closeQuickPet=()=>{if(voiceState!=='idle')cancelVoice();setChatConsent(false);pendingSmartSend.current=null;setQuickPet(null);void window.api?.petQuick(false)}
  // One click on the companion opens the small chat box, two clicks open the whole window.
  const petClick=useRef(0)
  const forgetPetClick=():void=>{window.clearTimeout(petClick.current);petClick.current=0}
  const clickPet=():void=>{
    if(petClick.current){forgetPetClick();changeMode('panel');return}
    petClick.current=window.setTimeout(()=>{petClick.current=0;void openQuickPet('chat')},300)
  }
  useEffect(()=>()=>window.clearTimeout(petClick.current),[])
  // One stable pointer capture on the root survives the live pet/dock visual swap.
  const petPointerDown=(event:ReactPointerEvent<HTMLDivElement>)=>{
    if(mode!=='pet'||event.button!==0||!(event.target instanceof Element))return
    // An entirely new press invalidates any stale session.
    if(pointerDrag.current?.started)window.api?.petDragEnd()
    pointerDrag.current=null;swallowPetClick.current=false
    const target=event.target,resize=target.closest<HTMLElement>('[data-pet-resize]')
    const moving=target.closest('#livePetCanvas,.l3-dock-handle,.l3-quick-titlebar,.l3-pet-tools,.l3-pet-drag-surface')
    const dock=!!target.closest('.l3-dock-handle')
    if(!resize&&(!moving||!dock&&target.closest('button,input,select,a')&&!target.closest('#livePetCanvas')))return
    const click=dock?'dock':target.closest('#livePetCanvas')?'pet':null
    pointerDrag.current={id:event.pointerId,x:event.screenX,y:event.screenY,lastX:event.screenX,kind:resize?'resize':'move',edge:resize?.dataset.petResize??'',started:false,click}
    // Capture on the stable root before the mouse leaves the thin edge or moves the native window.
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    if(resize){
      pointerDrag.current.started=true;swallowPetClick.current=true
      window.api?.petDragStart('resize',pointerDrag.current.edge,event.screenX,event.screenY,true)
    }
  }
  const petPointerMove=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const d=pointerDrag.current;if(!d||d.id!==event.pointerId)return
    if((event.buttons&1)===0){
      pointerDrag.current=null;swallowPetClick.current=true
      if(d.started)window.api?.petDragEnd()
      if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)
      return
    }
    if(!d.started&&Math.hypot(event.screenX-d.x,event.screenY-d.y)>=3){
      d.started=true;swallowPetClick.current=true;forgetPetClick()
      window.api?.petDragStart(d.kind,d.edge,d.x,d.y,true)
    }
    if(d.started){
      event.preventDefault();window.api?.petDragMove(event.screenX,event.screenY)
      // Purely visual: the companion leans while it is carried.
      if(d.kind==='move'){window.KuroWebPet?.sway((d.lastX-event.screenX)/14);d.lastX=event.screenX}
    }
  }
  const petPointerEnd=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const d=pointerDrag.current;if(!d||d.id!==event.pointerId)return
    if(event.type==='lostpointercapture'&&event.target!==event.currentTarget)return
    pointerDrag.current=null;swallowPetClick.current=true
    if(d.started)window.api?.petDragEnd()
    else if(event.type==='pointerup'){
      if(d.click==='dock')window.api?.petExpand()
      else if(d.click==='pet')clickPet()
    }
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)
  }
  useEffect(()=>{
    const stop=()=>{if(pointerDrag.current?.started)window.api?.petDragEnd();pointerDrag.current=null;swallowPetClick.current=true}
    window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop)
    return()=>{window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop);stop()}
  },[])
  const petEdges=()=> (['n','ne','e','se','s','sw','w','nw'] as const).map(edge=><div key={edge} aria-hidden="true" className={'l3-pet-resize l3-pet-resize-'+edge} data-pet-resize={edge}/>)
  // A Live talk goes on while you move between Home and Chat. Once no page shows it, the microphone is closed.
  const liveShown=mode==='pet'?quickPet==='chat':page==='home'||page==='chat'
  useEffect(()=>{if(!liveShown)live.talk.stop()},[liveShown,live.talk])
  const showPage = (target: Page): void => { const chatSurface=target==='chat'||target==='home'; if(!chatSurface){setChatConsent(false);pendingSmartSend.current=null;if(voiceState!=='idle')cancelVoice()} if(target==='style')setSettingsTab('general');if(target!==page)mainArea.current?.scrollTo(0,0);setPage(target);setAlert('') }

  const showSetting = (id: string): void => { showPage('style'); window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120) }

  const openTask = (from: string = selectedDay, title = ''): void => {
    let date = new Date(from + 'T18:00:00')
    if (!Number.isFinite(date.getTime()) || date.getTime() < Date.now() + 60_000) date = new Date(Date.now() + 86_400_000)
    setDraftTitle(title)
    setDraftDate(localInput(date))
    setDraftImportance('3')
    setDraftWorkload('2')
    setDraftReminders(preferences.defaultReminderMinutes===0?[]:[preferences.defaultReminderMinutes]);setManualEstimate(false)
    setEditingTaskId(null)
    setPreview(null)
    setAlert('')
    setModalOpen(true)
  }
  const openEditTask = (task: TaskRecord): void => {
    if (task.demo) { openTask(dayOf(task.dueAt), task.title); return }
    setEditingTaskId(task.id)
    setDraftTitle(task.title)
    setDraftDate(localInput(new Date(task.dueAt)))
    setDraftImportance(String(task.importance))
    setDraftWorkload(String(task.workloadHours))
    setDraftReminders(task.reminderOffsets??(task.remindMinutes===0?[]:[task.remindMinutes]));setManualEstimate(true)
    setPreview(null)
    setAlert('')
    setModalOpen(true)
  }
  const dismissModal = (): void => {
    if (preview?.ok) void window.api?.cognitiveCancel(preview.previewId)
    setPreview(null); setModalOpen(false)
  }
  // The form takes the keyboard while it is open and gives it back afterwards.
  const taskForm = useRef<HTMLDivElement>(null), untouchedTask = useRef('')
  const typedTask = JSON.stringify([draftTitle, draftDate, draftImportance, draftWorkload, draftReminders])
  useEffect(() => {
    if (!modalOpen || mode === 'pet') return
    const opener = document.activeElement as HTMLElement | null
    untouchedTask.current = typedTask
    taskForm.current?.querySelector('input')?.focus()
    return () => opener?.focus()
  }, [modalOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  const leaveTaskForm = (event: React.KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    if (typedTask === untouchedTask.current || window.confirm('Close without saving this task?')) dismissModal()
  }
  const prepareTask = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!window.api?.cognitivePreview) { setAlert('Open LUMI in Electron to save tasks.'); return }
    setLoading(true)
    try {
      if (!draftDate || Number.isNaN(new Date(draftDate).getTime())) throw new Error('Choose a valid date and time.')
      const raw: TaskDraft = {
        title: draftTitle, dueAt: new Date(draftDate).toISOString(),
        ...(manualEstimate?{importance:Number(draftImportance),workloadHours:Number(draftWorkload)}:estimateTask(draftTitle))
      }
      const result = await (editingTaskId
        ? window.api.cognitivePreviewEdit(editingTaskId, raw)
        : window.api.cognitivePreview(raw)) as Preview
      if(result.ok&&!result.preview.conflicts?.length){await confirmTask(result);return}
      setPreview(result)
      setAlert(!result.ok ? result.issues.map(x => x.message).join(' ') : '')
    } catch (e) { setAlert(errorText(e)) }
    finally { setLoading(false) }
  }
  const confirmTask = async (chosen: Preview|null=preview): Promise<void> => {
    if (!chosen?.ok || !window.api?.cognitiveConfirm) return
    setLoading(true)
    try {
      const created = await window.api.cognitiveConfirm(chosen.previewId,draftReminders) as TaskRecord
      setPreview(null); setModalOpen(false); setEditingTaskId(null)
      setShowExamples(false)
      setSelectedDay(dayOf(created.dueAt))
      setMonthDate(new Date(new Date(created.dueAt).getFullYear(), new Date(created.dueAt).getMonth(), 1))
      await refresh()
      if(quickPet==='reminder'){setPetReminder('Task saved: '+created.title);setPetActivity('Reminder');window.clearTimeout(reminderTimeout.current);reminderTimeout.current=window.setTimeout(()=>{setPetReminder('');setPetActivity('Idle')},6000)}
      setAlert((editingTaskId ? 'Task updated' : 'Task created') + ' — calendar and reasoning updated.')
    } catch (e) { setAlert(errorText(e)) }
    finally { setLoading(false) }
  }
  const editPreferences = (part: Partial<UserPreferences>): void => { setPreferences(old => ({...old, ...part})); setUnsavedPreferences(true) }
  const savePreferences = async (): Promise<void> => {
    if (!window.api?.cognitiveSavePreferences) return
    setSavingPreferences(true)
    try {
      const latest=await window.api.cognitiveGetPreferences() as UserPreferences; const stored = await window.api.cognitiveSavePreferences({...preferences,focusUntil:latest.focusUntil,focusSeconds:latest.focusSeconds,focusPausedSeconds:latest.focusPausedSeconds}) as UserPreferences
      setPreferences(stored)
      setUnsavedPreferences(false)
      setAlert('Preferences saved locally in the LUMI Knowledge Base.')
    } catch (error) { setAlert('Preferences not saved: ' + errorText(error)) }
    finally { setSavingPreferences(false) }
  }
  const toggleTask = async (task: TaskRecord): Promise<void> => {
    if (task.demo) { openTask(dayOf(task.dueAt), task.title); return }
    try {
      const finishing=task.status!=='completed'
      await window.api?.cognitiveComplete(task.id, finishing)
      await refresh()
      if(finishing)setReactionSignal(v=>v+1)
    } catch (e) { setAlert(errorText(e)) }
  }
  const removeTask = async (task: TaskRecord): Promise<void> => {
    if (!window.confirm('Delete "' + task.title + '" and its reasoning history?')) return
    try { await window.api?.cognitiveDelete(task.id); await refresh(); setAlert('Task deleted.') }
    catch (e) { setAlert(errorText(e)) }
  }
  const openReasoning = async (task: TaskRecord): Promise<void> => {
    const request=++reasoningRequest.current
    setPage('reasoning');setReasoningTab('task');setReason(null);setReminderContext(null)
    if (task.demo) { setSelectedReasoning(null); setReason(null); setReminderContext(null);return }
    setSelectedReasoning(task.id);setReminderContext(null)
    try {
      const traces = await window.api?.cognitiveListTraces(task.id) as { decision: Decision }[] | undefined
      if(request!==reasoningRequest.current)return
      setReason(traces?.at(-1)?.decision ?? null)
      const context=await window.api.cognitiveReminderContext(task.id) as typeof reminderContext
      if(request===reasoningRequest.current)setReminderContext(context)
    } catch (e) { if(request===reasoningRequest.current)setAlert(errorText(e)) }
  }
  const sendChatText = async (text: string, source: 'text'|'voice' = 'text', voice?: VoiceResult, approved=false, shown=text.trim()): Promise<void> => {
    if(!text.trim()||busyRef.current||liveActive||modeBusy)return
    stopSpeaking();busyRef.current=true;setChatBusy(true);setVoiceError('');setPetActivity('Thinking');setStreamText('');setVoiceDraft(undefined)
    const userId=messageCounter.current++
    setMessages(current=>[...current,{id:userId,who:'user',text:shown,voice}]);setChatInput('')
    try {
      const answer: ChatReply=await window.api.chatTurn(text.trim(),source,approved)
      const replyId=messageCounter.current++
      setMessages(current=>[...current,{id:replyId,who:'lumi',text:answer.text,summary:answer.summary,tasks:answer.tasks,analysis:answer.analysis,model:answer.model}])
      if(answer.cloudNotice)setVoiceError('Cloud unavailable. Continued locally.');setChatPending(!!answer.pending);setChatConfirmable(!!answer.confirmable);setUndoAvailable(old=>answer.undoAvailable||(!/^undo[.! ]*$/i.test(text)&&old))
      if(answer.changed) {
        setShowExamples(false);await refresh()
        const next=await window.api.cognitiveGetPreferences() as UserPreferences;setPreferences(next)
        setReactionSignal(v=>v+1)
      }
      if(preferences.speakReplies||source==='voice')speak(answer.text,answer.model==='gemini')
      else setPetActivity('Idle')
    }catch(error){const replyId=messageCounter.current++;setMessages(current=>[...current,{id:replyId,who:'lumi',text:'I could not complete that request. '+errorText(error)}]);setPetActivity('Idle')}
    finally{busyRef.current=false;setChatBusy(false);setStreamText('');void window.api?.localModelStatus().then(setModels).catch(()=>undefined);void window.api?.aiStatus().then(setAIStatus).catch(()=>undefined)}
  }
  const sendChat = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();if(!chatInput.trim()||modeBusy||chatBusy||liveActive)return;
    if(smartMode&&aiStatus&&(aiStatus.hasKey||aiStatus.managedAvailable)&&!cloudApproved&&aiStatus.requestsToday<aiStatus.settings.dailyLimit&&!chatPending&&publicTextEligible(chatInput)){pendingSmartSend.current={text:chatInput,voice:voiceDraft};setChatConsent(true);return}
    void sendChatText(chatInput,voiceDraft?'voice':'text',voiceDraft,cloudApproved)
  }
  const toggleVoice = async ():Promise<void>=>{
    if(voiceState==='listening'){voiceSession.current?.stop();return}
    if(voiceState!=='idle'||busyRef.current||liveActive||modeBusy)return
    if(!models.voice){setVoiceError('Whisper is unavailable. Text chat is still ready.');return}
    setVoiceError('');setVoiceState('starting');stopSpeaking();setPetActivity('Listening')
    const generation=++voiceGeneration.current
    try{
      const session=await startVoiceCapture(setVoiceLevel,wav=>{
        if(generation!==voiceGeneration.current)return
        voiceSession.current=null;setVoiceState('transcribing');setPetActivity('Thinking')
        void window.api.transcribeVoice(wav,voiceLanguage).then(result=>{
          if(generation!==voiceGeneration.current)return
          setVoiceState('idle');if(voiceLanguage==='zh'||result.language==='zh'||/[\u3400-\u9fff]/.test(result.text)||(smartMode&&aiStatus&&(aiStatus.hasKey||aiStatus.managedAvailable)&&!chatPending&&publicTextEligible(result.text))){setChatInput(result.text);setVoiceDraft(result);setPetActivity('Idle');setVoiceError('Review the transcription before sending. You can edit the text or record again.')}else void sendChatText(result.text,'voice',result,false)
        }).catch(error=>{if(generation===voiceGeneration.current){setVoiceError(errorText(error));setVoiceState('idle');setPetActivity('Idle')}})
      },message=>{if(generation===voiceGeneration.current){voiceSession.current=null;setVoiceError(message);setVoiceState('idle');setPetActivity('Idle')}})
      if(generation!==voiceGeneration.current){session.cancel();return}
      voiceSession.current=session;setVoiceState('listening')
    }catch(error){if(generation===voiceGeneration.current){setVoiceError(errorText(error));setVoiceState('idle');setPetActivity('Idle')}}
  }
  const moveWorkflow=async(task:TaskRecord,workflow:Workflow):Promise<void>=>{
    if(task.demo)return
    try{await window.api.cognitiveWorkflow(task.id,workflow);await refresh();if(workflow==='done')setReactionSignal(v=>v+1)}catch(e){setAlert(errorText(e))}
  }
  const focusAction=async(action:FocusAction,seconds?:number):Promise<void>=>{
    try{const next=await window.api.cognitiveFocus(action,seconds) as UserPreferences;setPreferences(old=>({...old,focusUntil:next.focusUntil,focusSeconds:next.focusSeconds,focusPausedSeconds:next.focusPausedSeconds}));window.dispatchEvent(new Event('lumi-history-changed'));setAlert('')}
    catch(e){setAlert(errorText(e))}
  }
  const setFocus = async (minutes:number):Promise<void>=>{await focusAction(minutes?'start':'reset',minutes*60)}
  const petMood: CompanionMood = ({Idle:'idle',Listening:'listening',Thinking:'thinking',Speaking:'speaking',Reminder:'alert'} as const)[petActivity]
  const shiftMonth = (step: number): void => {const next=new Date(monthDate.getFullYear(),monthDate.getMonth()+step,1);const old=new Date(selectedDay+'T12:00:00');const last=new Date(next.getFullYear(),next.getMonth()+1,0).getDate();setMonthDate(next);setSelectedDay(dayKey(new Date(next.getFullYear(),next.getMonth(),Math.min(old.getDate(),last))))}
  const selectDate = (date: Date): void => { setSelectedDay(dayKey(date)); setMonthDate(new Date(date.getFullYear(), date.getMonth(), 1)) }

  const openFromChat = (named: ChatTask): void => {const task=tasks.find(t=>t.id===named.id);if(task&&named.why)void openReasoning(task);else if(task)openEditTask(task)}

  // Both chat surfaces share the same conversation, draft, transport and privacy controls.
  const settled=liveActive||modeBusy||chatBusy||voiceState!=='idle'
  // Save, Not now and Undo stay with the message they belong to, also when a Live talk came after it.
  const lastWritten=messages.findLast(m=>m.model!=='gemini-live')
  const draftIntent=lastWritten?.analysis?.find(x=>x.intent!=='conversation')?.intent
  const yes=draftIntent==='create'&&lastWritten!.analysis!.length>1?'Save tasks':({create:'Save task',edit:'Save change',delete:'Delete',complete:'Mark done'} as Record<string,string>)[draftIntent??'']??'Yes',no=draftIntent==='create'?'Not now':'Cancel'
  // the words on the button are also what your bubble says
  const press=(command:string,label=command):void=>void sendChatText(command,'text',undefined,false,label)
  const chatActions = (chatPending||undoAvailable)&&<div className="l3-chat-actions">{chatPending&&<>{chatConfirmable&&<button type="button" className="yes" disabled={settled} onClick={()=>press('Confirm',yes)}><Icon name="tick" size={15} strokeWidth={2.6}/>{yes}</button>}<button type="button" className="no" disabled={settled} onClick={()=>press('Cancel',no)}>{no}</button></>}{undoAvailable&&!chatPending&&<button type="button" className="no" disabled={settled} onClick={()=>press('Undo')}><Icon name="undo" size={15}/>Undo</button>}</div>
  // The answer to "Save task" brings the same analysis once more. It is already on the page, so it is not drawn twice.
  const seenAbove=(m:Message):boolean=>{const above=messages.slice(0,messages.indexOf(m)).findLast(x=>x.analysis?.length)?.analysis;return !!above&&!!m.analysis&&above.length===m.analysis.length&&m.analysis.every((a,i)=>a.title===above[i].title&&a.dueAt===above[i].dueAt&&a.priority===above[i].priority&&a.remindMinutes===above[i].remindMinutes&&a.workloadHours===above[i].workloadHours)}
  const chatMessages = <>{messages.map(m => <div className={'l3-message '+m.who+(m===messages[0]&&!m.analysis&&!m.model?' greeting':'')} key={m.id}>
              {m.who === 'lumi' && <span className="l3-chat-star">✦</span>}
              <div className="l3-message-content"><p>{(mode!=='pet'&&m.summary)||m.text}</p>
                {mode!=='pet'&&!!m.tasks?.length&&<ChatTasks tasks={m.tasks} most={page==='home'?3:undefined} known={id=>tasks.some(t=>t.id===id)} onOpen={openFromChat} onMore={()=>showPage('chat')}/>}
                {m.liveInterrupted&&<small className="l3-model-label">Interrupted</small>}
                {m.voice&&<div className="l3-voice-meta"><Icon name="mic" size={13}/> Voice · {m.voice.language.toUpperCase()} · {m.voice.seconds.toFixed(1)}s · {m.voice.signalDb} dBFS</div>}
                {!seenAbove(m)&&m.analysis?.filter(a=>a.intent!=='conversation'&&(a.title||a.reason||a.assumptions?.length||a.missing?.length||a.conflicts?.length)).map((a,i)=><div className="l3-chat-analysis" key={i}>
                  <div className="l3-analysis-heading"><Icon name="sparkle" size={16}/><strong>{a.intent==='create'?'Task analysis':a.intent[0].toUpperCase()+a.intent.slice(1)}</strong>{a.priority&&<span className={'l3-priority p-'+a.priority.toLowerCase().replace(' ','-')}>{a.priority}</span>}</div>
                  {a.title&&<dl><dt>Task</dt><dd>{a.title}</dd>{a.dueAt&&<><dt>Deadline</dt><dd>{nearDay(a.dueAt)}{a.dueAt.includes('T')&&' · '+prettyTime(a.dueAt)}</dd></>}{a.importance!==undefined&&<><dt>Importance</dt><dd>{a.importance}/5</dd></>}{a.workloadHours!==undefined&&<><dt>Effort</dt><dd>{a.workloadHours} h</dd></>}{a.remindMinutes!==undefined&&<><dt>Reminder</dt><dd>{reminderLabel(a.remindMinutes)}{a.remindMinutes>0?' before deadline':''}</dd></>}{a.score!==undefined&&<><dt>Fuzzy score</dt><dd>{a.score.toFixed(1)}/100</dd></>}</dl>}
                  {!!a.assumptions?.length&&<small>{a.assumptions.join(' · ')}</small>}
                  {!!a.missing?.length&&<small className="l3-analysis-missing">Needs: {a.missing.join(', ')}</small>}
                  {!!a.conflicts?.length&&<div className="l3-conflict-warning"><strong>Possible schedule conflict</strong>{a.conflicts.map((c,j)=><small key={j}>{c.message}</small>)}</div>}{a.reason&&<details><summary>Why this suggestion?</summary><p>{a.reason}</p></details>}
                </div>)}
                {mode!=='pet'&&m===lastWritten&&m.who==='lumi'&&!chatBusy&&chatActions}
              </div>
            </div>)}{chatBusy&&streamText&&<div className="l3-message lumi"><div className="l3-message-content"><p>{streamText}</p></div></div>}{chatBusy&&!streamText&&<div className="l3-message lumi"><span className="l3-chat-star">✦</span><span className="l3-live-typing" role="status">Thinking <i/><i/><i/></span></div>}</>
  const chatVoiceFeedback = <>{voiceState!=='idle'&&<div className="l3-voice-status" role="status"><span>{voiceState==='starting'?'Opening microphone…':voiceState==='listening'?'Listening · pause to finish':'Transcribing locally…'}</span>{voiceState==='listening'&&<span className="l3-voice-wave" aria-hidden="true">{Array.from({length:9},(_,i)=><i key={i} style={{height:4+voiceLevel*(9+(i%3)*11)}}/>)}</span>}<button type="button" onClick={cancelVoice}>Cancel</button></div>}
            {voiceError&&<p className="l3-voice-error" role="alert">{voiceError}</p>}</>
  const typed=!!chatInput.trim()
  const chatForm = <form className="l3-chat-form" onSubmit={sendChat}><button type="button" className={'l3-mic-button'+(voiceState==='listening'?' recording':'')} title={voiceState==='listening'?'Finish recording':'Start voice input'} aria-label={voiceState==='listening'?'Finish recording':'Start voice input'} disabled={modeBusy||liveActive||chatBusy||voiceState==='starting'||voiceState==='transcribing'} onClick={()=>void toggleVoice()}><Icon name={voiceState==='listening'?'stop':'mic'}/></button>
              <input value={chatInput} maxLength={2000} disabled={modeBusy||liveActive||chatBusy||voiceState!=='idle'} onChange={e=>setChatInput(e.target.value)} placeholder={page==='home'?'Message LUMI…':'Remind me to study tomorrow at 5 PM…'} aria-label="Message LUMI"/>{typed&&<button type="submit" disabled={modeBusy||liveActive||chatBusy||voiceState!=='idle'} aria-label="Send message"><Icon name="send"/></button>}</form>
  const liveButton = voiceState==='idle'&&!typed&&<LiveButton live={live} allowed={smartMode&&!!(aiStatus?.hasKey||aiStatus?.managedAvailable)} hint={smartMode?'Online Live is currently unavailable.':'Live is off in Private Mode.'} busy={modeBusy||chatBusy} onSetup={()=>{if(mode==='pet')changeMode('panel');showSetting('lumi-gemini-connection')}}/>
  const composer = <div className={'lv-row'+(liveActive?' calling':'')+(typed?' typed':'')}>{liveActive?<LiveBar live={live} activity={petActivity}/>:<>{chatForm}{liveButton}</>}</div>
  // While you talk: the ball, your last words, and LUMI's answer to them.
  const lived=messages.filter(m=>m.id>=liveFrom),asked=lived.findLastIndex(m=>m.who==='user')
  const liveStage = liveActive&&<LiveStage live={live} skin={skin} activity={petActivity} heard={lived[asked]?.text} said={lived.slice(asked+1).findLast(m=>m.who==='lumi')?.text}/>
  const suggestions = <div className="lh-suggest">{(['What is due today?','Show my schedule for tomorrow','Why is this my priority?'] as const).map(text=><button type="button" key={text} onClick={()=>void sendChatText(text)}>{text}</button>)}</div>
  const phase = liveActive?'live':messages.length>1||chatBusy||chatPending||undoAvailable?'talking':'rest'
  useLayoutEffect(()=>{
    const pet=homePet.current;if(!pet){petSpot.current=null;return}
    const now={x:pet.offsetLeft,y:pet.offsetTop,w:pet.offsetWidth},was=petSpot.current;petSpot.current=now
    if(was&&(was.x!==now.x||was.y!==now.y)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)pet.animate([{transformOrigin:'0 0',transform:`translate(${was.x-now.x}px,${was.y-now.y}px) scale(${was.w/now.w})`},{transformOrigin:'0 0',transform:'none'}],{duration:480,easing:'cubic-bezier(.3,1.2,.4,1)'})
  },[phase,page])
  const restoreArchive=async(entry:ArchiveEntry):Promise<void>=>{await window.api.aiResetChat();liveCursor.current={};setMessages(entry.messages.map(m=>({id:messageCounter.current++,...m})));setChatInput('');setVoiceDraft(undefined);setStreamText('');setChatPending(false);setChatConfirmable(false);setUndoAvailable(false);setAIStatus(await window.api.aiPublicSession(false))}
  const onDataChanged=async(category?:ClearCategory):Promise<void>=>{
    if(category==='tasks'){setTasks(await window.api.cognitiveListTasks() as TaskRecord[]);setPreferences(await window.api.cognitiveGetPreferences() as UserPreferences);reasoningRequest.current++;setSelectedReasoning(null);setReason(null);setReminderContext(null);setPetReminder('')}
    if(category==='tasks'||category==='memories'||category==='session'||category==='key'){
      liveCursor.current={};setMessages([{id:messageCounter.current++,who:'lumi',text:'New conversation. How can I help?'}]);setChatPending(false);setChatConfirmable(false);setUndoAvailable(false);setChatInput('');setVoiceDraft(undefined);setStreamText('');setAIStatus(await window.api.aiStatus())
    }
  }
  const chatConsentDialog = chatConsent&&<ChatConsent kind="chat" onCancel={()=>{const pending=pendingSmartSend.current;pendingSmartSend.current=null;setChatConsent(false);void (async()=>{await changeAIMode('offline');if(pending)await sendChatText(pending.text,pending.voice?'voice':'text',pending.voice,false)})()}} onConfirm={()=>{const pending=pendingSmartSend.current;pendingSmartSend.current=null;setChatConsent(false);void (async()=>{const approved=await setPublicChat(true);if(pending)await sendChatText(pending.text,pending.voice?'voice':'text',pending.voice,approved)})()}}/>

  const calendar = <div className="l3-cal-main">
    <div className="l3-cal-toolbar">
      <div className="l3-cal-month"><button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><Icon name="chevron-left"/></button>
        <strong>{monthLabel}</strong>
        <button type="button" aria-label="Next month" onClick={() => shiftMonth(1)}><Icon name="chevron-right"/></button>
      </div>
      <div className="l3-segments">{(['month','week','agenda','timeline','life'] as MonthView[]).map(v =>
        <button type="button" key={v} onClick={() => chooseView(v)} aria-pressed={shownView === v} className={shownView === v ? 'active' : ''}>{v[0].toUpperCase()+v.slice(1)}</button>)}</div>
    </div>
    {shownView !== 'agenda' && shownView !== 'timeline' ? <>
      <div className="l3-cal-weekdays">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <span key={d}>{d}</span>)}</div>
      <div onKeyDown={event=>walkDays(event,event.currentTarget.querySelectorAll<HTMLElement>('.l3-day-cell'))} className={'l3-cal-grid' + (shownView === 'week' ? ' week' : shownView==='life'?' life-grid':'')} style={shownView !== 'week' ? {gridTemplateRows: 'repeat(' + calendarDays.length / 7 + ', minmax(0, 1fr))'} : undefined}>
        {(shownView === 'week' ? weekDays : calendarDays).map(date => {
          const key = dayKey(date)
          const entry=album.entries.find(e=>e.day===key)
          const emoji=moodEmoji(entry)
          const moodMark=emoji?<span className="l3-day-mood" role="img" aria-label={entry?.mood} title={entry?.mood}>{emoji}</span>:null
          if(shownView==='life'){
            const photos=album.photos.filter(photo=>photo.day===key)
            return <button type="button" key={key} onClick={e=>{selectDate(date);if(photos.length&&e.target instanceof Element&&e.target.closest(".life-stack img,.life-stack small")){const rect=e.currentTarget.getBoundingClientRect();setGalleryOpen({day:key,x:rect.x+rect.width/2-window.innerWidth/2,y:rect.y+rect.height/2-window.innerHeight/2})}}} aria-label={key+', '+photos.length+' photos'+(entry?.mood?', '+entry.mood:'')}
              className={'l3-day-cell'+(entry?' has-entry':'')+(emoji?' has-mood':'')+(key===selectedDay?' chosen':'')+(key===today?' today':'')+(date.getMonth()!==monthDate.getMonth()?' outside':'')}>
              <span className="l3-day-number">{date.getDate()}</span>{moodMark}
              {!!photos.length&&<PhotoStack photos={photos}/>}
            </button>
          }
          const events = sorted.filter(t => dayOf(t.dueAt) === key)
          return <button type="button" key={key} onClick={() => selectDate(date)} aria-label={prettyDay(date)+', '+events.length+' tasks'+(entry?.mood?', '+entry.mood:'')}
            className={'l3-day-cell' + (emoji?' has-mood':'') + (key === selectedDay ? ' chosen' : '') + (key === dayKey(now) ? ' today' : '') +
              (date.getMonth() !== monthDate.getMonth() && shownView !== 'week' ? ' outside' : '')}>
            <span className="l3-day-number">{date.getDate()}</span>{moodMark}{events.length>0&&<span className="l3-day-compact-count">{events.length} <span>task{events.length===1?'':'s'}</span></span>}
            {events.slice(0, shownView === 'week' ? 5 : 2).map(event =>
              <span className={'l3-event-chip p-'+priorityOf(event).toLowerCase().replace(' ','-')+(event.status==='completed'?' done':'')} key={event.id} title={event.title} onClick={e=>{e.stopPropagation();openEditTask(event)}}>{event.title}</span>)}
            {events.length > (shownView === 'week' ? 5 : 2) && <span className="l3-more">+{events.length-(shownView === 'week'?5:2)} more</span>}
          </button>
        })}
      </div>
    </> : shownView === 'timeline' ? <DailyTimeline log={activityLog} day={selectedDay} today={today} select={selectDate} tasks={sorted} onCheck={toggleTask} onOpen={openEditTask} journals={album.entries} onJournal={()=>openLetterOf(selectedDay)}/> : <div className="l3-agenda-list">
      {sorted.length ? sorted.map(t => <MiniTask key={t.id} task={t} onCheck={toggleTask} onWhy={openReasoning} onEdit={openEditTask}/>) :
        <div className="l3-empty">No tasks yet. Add one from your calendar.</div>}
    </div>}
    {shownView==='life'?<div className="l3-cal-foot"><button type="button" className="quiet" onClick={()=>selectDate(new Date())}><Icon name="calendar" size={14}/>Back to today</button><span>Select a day to add or view photos.</span></div>:<div className="l3-cal-foot"><button type="button" className="quiet" onClick={()=>selectDate(new Date())}><Icon name="calendar" size={14}/>Back to today</button>
      <button type="button" onClick={() => openTask(selectedDay)}><Icon name="plus" size={14}/> New task</button></div>}
  </div>

  const taskEditorContent = !preview?.ok ? <form onSubmit={prepareTask} className="l3-modal-form">
        <label>Task name<input required value={draftTitle} maxLength={120} onChange={e=>setDraftTitle(e.target.value)} placeholder="Finish Cognitive Computing assignment"/></label>
        <label>Deadline<input required type="datetime-local" value={draftDate} onChange={e=>setDraftDate(e.target.value)}/></label>
        <div className="l3-auto-estimate"><span>Priority calculated automatically by LUMI</span><button type="button" onClick={()=>{if(!manualEstimate){const e=estimateTask(draftTitle);setDraftImportance(String(e.importance));setDraftWorkload(String(e.workloadHours))}setManualEstimate(!manualEstimate)}}>{manualEstimate?'Use automatic estimates':'Adjust estimates'}</button></div>
        {manualEstimate&&<div className="l3-field-row"><div className="l3-form-field"><span>Importance (1–5)</span><LumiSelect label="Importance (1–5)" value={draftImportance} onChange={setDraftImportance} options={['Low','Low–medium','Medium','High','Very important'].map((label,i)=>({value:String(i+1),label:(i+1)+' — '+label}))}/></div>
        <label>Estimated workload (hours)<input required type="number" min=".5" max="40" step=".5" value={draftWorkload} onChange={e=>setDraftWorkload(e.target.value)}/></label></div>}
        <div className="l3-reminder-editor"><strong>Reminders</strong><div className="l3-reminder-chips">{draftReminders.length?draftReminders.map(n=><button type="button" key={n} onClick={()=>setDraftReminders(old=>old.filter(v=>v!==n))} aria-label={'Remove '+reminderLabel(n)}>{reminderLabel(n)}{n>0?' before':''}<Icon name="close" size={13}/></button>):<span>No reminders</span>}</div>
          <div className="l3-reminder-add"><LumiSelect label="Add reminder" value={reminderChoice} onChange={setReminderChoice} options={[...reminderOptions.filter(n=>n!==0).map(n=>({value:String(n),label:reminderLabel(n)+(n>0?' before':'')})),{value:'custom',label:'Custom time before deadline'},{value:'exact',label:'Choose date and time'}]}/><button type="button" disabled={draftReminders.length>=20||(reminderChoice==='exact'&&(!exactReminder||Date.parse(exactReminder)<Date.now()||Date.parse(exactReminder)>Date.parse(draftDate)||Date.parse(draftDate)-Date.parse(exactReminder)>604800000))||reminderChoice==='custom'&&(!Number.isInteger(Number(customLead)*Number(customUnit))||Number(customLead)*Number(customUnit)<1||Number(customLead)*Number(customUnit)>10080)} onClick={()=>{const n=reminderChoice==='exact'?(Math.round((Date.parse(draftDate)-Date.parse(exactReminder))/60000)||-1):reminderChoice==='custom'?Number(customLead)*Number(customUnit):Number(reminderChoice);setDraftReminders(old=>[...new Set([...old,n])].sort((a,b)=>b-a))}} aria-label="Add reminder"><Icon name="plus" size={16}/> Add</button></div>
          {reminderChoice==='exact'&&<><input aria-label="Exact reminder time" type="datetime-local" max={draftDate} value={exactReminder} onChange={e=>setExactReminder(e.target.value)}/><small>Up to 7 days early; reminders follow the deadline if it changes.</small></>}
          {reminderChoice==='custom'&&<div className="l3-reminder-add"><input aria-label="Custom reminder amount" type="number" min="1" max={10080/Number(customUnit)} step="1" value={customLead} onChange={e=>setCustomLead(e.target.value)}/><LumiSelect label="Reminder unit" value={customUnit} onChange={setCustomUnit} options={[{value:'1',label:'Minutes before'},{value:'60',label:'Hours before'},{value:'1440',label:'Days before'}]}/></div>}
        </div>
        {alert && <p className="l3-validation" role="alert">{alert}</p>}
        <button className="l3-primary-btn" type="submit" disabled={loading}><Icon name="bulb" size={17}/> {loading?'Checking...':editingTaskId ? 'Save changes' : 'Create task'}</button>
      </form> : <div className="l3-modal-review">
        <div className="l3-preview-result"><span>Suggested Priority</span><strong>{preview.preview.decision.priority}</strong><b>{preview.preview.decision.score.toFixed(1)} / 100</b></div>
        <p>{preview.preview.decision.explanation}</p>{!!preview.preview.conflicts?.length&&<div className="l3-conflict-warning"><strong>Possible schedule conflict</strong>{preview.preview.conflicts.map((c,i)=><small key={i}>{c.message}</small>)}</div>}
        <div className="l3-modal-actions"><button type="button" onClick={dismissModal}>Cancel</button>
          <button type="button" className="l3-primary-btn" disabled={loading} onClick={()=>void confirmTask()}><Icon name="check" size={17}/>{loading?'Saving...':editingTaskId ? 'Confirm update' : 'Confirm & save'}</button></div>
      </div>

  return <div className={'l3-app theme-lavender skin-'+skin+(mode==='pet'?' is-pet':'')+(maximized?' is-maximized':'')+' companion-hidden'+(page==='focus'?' page-focus':'')+(petState.collapsed&&mode==='pet'?' pet-docked':'')+(quickPet&&mode==='pet'?' pet-quick':'')+(petState.dockPreview&&mode==='pet'?' pet-dock-preview preview-'+petState.dockPreview:'')+(petState.dragging&&mode==='pet'?' pet-gesture':'')+(page==='calendar'?' page-calendar':'')}
    onPointerDownCapture={petPointerDown} onPointerMoveCapture={petPointerMove} onPointerUpCapture={petPointerEnd} onPointerCancelCapture={petPointerEnd} onLostPointerCapture={petPointerEnd}
    onClickCapture={event=>{if(mode==='pet'&&swallowPetClick.current&&event.detail>0){swallowPetClick.current=false;event.preventDefault();event.stopPropagation()}}}
    onContextMenuCapture={event=>{if(mode==='pet'&&!petState.collapsed&&!quickPet){event.preventDefault();event.stopPropagation();openPetMenu()}}}>
    <KuroCat mode={mode} enabled={mode==='pet'&&!petState.collapsed&&!quickPet} character={character} keyboard={keyboard} followTyping={followTyping} movieMode={movieMode} reactionSignal={reactionSignal} accessory={charm} showKeyboard={showKeyboard} showMouse={showMouse} onClick={clickPet} onOpenPanel={()=>changeMode('panel')}/>
    {mode==='pet' ? petState.collapsed?<button type="button" className={'l3-dock-handle '+(petState.dock||'right')} aria-label="Expand desktop companion" title="Click or drag to expand LUMI" onClick={()=>window.api?.petExpand()}><Icon name={petState.dock==='left'?'chevron-right':'chevron-left'} size={12}/></button>:quickPet?<div className={'l3-quick-pet quick-'+quickPet} role="dialog" aria-label={quickPet==='chat'?'Quick chat':'Create task'}>
      <header className="l3-quick-titlebar"><div className="l3-quick-heading"><span className="l3-quick-emblem"><Icon name={quickPet==='chat'?'chat':'calendar'} size={19}/></span><strong>{quickPet==='chat'?'Chat with LUMI':'New task'}</strong></div><div className="l3-quick-window-actions"><button type="button" title="Open full LUMI window" aria-label="Open LUMI" onClick={()=>changeMode('panel')}><Icon name="monitor" size={17}/></button><button type="button" title="Return to desktop pet" aria-label={quickPet==='reminder'?'Close form':'Close quick panel'} onClick={()=>{if(quickPet==='reminder')dismissModal();else closeQuickPet()}}><Icon name="close" size={17}/></button></div></header>
      {quickPet==='chat'?<div className="l3-quick-chat-body">{liveActive?liveStage:<div className="l3-quick-feed">{chatMessages}<div ref={chatEnd}/></div>}<div className="l3-quick-composer">{!liveActive&&chatActions}{chatVoiceFeedback}{composer}<small>{liveActive?'Live: your voice goes to the cloud, 3 minutes at most':!smartMode?'Private: everything stays on this device':cloudApproved?'Smart: public questions may use the cloud in this chat':'Smart: LUMI asks before it uses the cloud'}</small></div>{chatConsentDialog}</div>:<div className="l3-quick-task-body">{taskEditorContent}</div>}
      {petEdges()}
    </div>:<div className="l3-pet-viewport">
      <div className="l3-pet-drag-surface" aria-hidden="true"/>
      <div className="l3-pet-tools">
        <button type="button" className="l3-pet-open" onClick={()=>changeMode('panel')} title="Return to the LUMI window"><Icon name="monitor" size={14}/> Open LUMI</button>
        <button type="button" className="l3-pet-options" aria-label="Desktop pet options" aria-expanded={petMenu} onClick={()=>petMenu?closePetMenu():openPetMenu()}><Icon name="ellipsis" size={18}/></button>
        <button type="button" title="Resize desktop pet (Ctrl + mouse wheel or drag an edge)" aria-label="Resize desktop pet" onClick={()=>{openPetMenu();setPetMenuTab('resize')}}><Icon name="expand" size={14}/></button>
      </div>
      {petMenu&&<div className="l3-pet-menu" role="menu">
        {petMenuTab!=='main'&&<button role="menuitem" type="button" onClick={()=>setPetMenuTab('main')}><Icon name="chevron-left" size={14}/> Back</button>}
        {petMenuTab==='main'&&<>
          <button role="menuitem" type="button" onClick={()=>changeMode('panel')}><Icon name="monitor" size={16}/> Open LUMI</button>
          <button role="menuitem" type="button" onClick={()=>void openQuickPet('chat')}><Icon name="chat" size={16}/> Quick chat</button>
          <button role="menuitem" type="button" onClick={()=>void openQuickPet('reminder')}><Icon name="bell" size={16}/> Quick reminder</button>
          <button role="menuitem" type="button" onClick={()=>setPetMenuTab('companion')}>Switch companion <Icon name="chevron-right" size={14}/></button>
          <button role="menuitem" type="button" onClick={()=>setPetMenuTab('accessories')}>Keyboard &amp; accessories <Icon name="chevron-right" size={14}/></button>
          <button role="menuitem" type="button" onClick={()=>setPetMenuTab('resize')}>Resize · {petState.size??100}%</button>
          <button role="menuitemcheckbox" aria-checked={followTyping} type="button" onClick={()=>setFollowTyping(v=>!v)}><MenuTick on={followTyping}/>Follow typing</button>
          <button role="menuitemcheckbox" aria-checked={petState.alwaysOnTop!==false} type="button" onClick={()=>window.api?.petPreferences(petState.edgeDock!==false,petState.alwaysOnTop===false)}><MenuTick on={petState.alwaysOnTop!==false}/>Always on top</button>
          <button role="menuitemcheckbox" aria-checked={petState.edgeDock!==false} type="button" onClick={()=>window.api?.petPreferences(petState.edgeDock===false,petState.alwaysOnTop!==false)}><MenuTick on={petState.edgeDock!==false}/>Auto-hide at screen edge</button>
          <button role="menuitem" type="button" onClick={()=>{setMovieMode(v=>!v);closePetMenu()}}><Icon name="play" size={16}/> {movieMode?'Exit movie mode':'Movie mode'}</button>
          <button role="menuitem" type="button" onClick={()=>{closePetMenu();window.api?.minimizeWindow()}}>Minimize pet</button>
        </>}
        {petMenuTab==='companion'&&characterIds.map(char=><button role="menuitemradio" aria-checked={character===char} key={char} type="button" onClick={()=>setCharacter(char)}><MenuTick on={character===char}/>{companionName(char)}</button>)}
        {petMenuTab==='accessories'&&<>{keyboardSkins.map(k=><button role="menuitemradio" type="button" key={k.id} aria-checked={keyboard===k.id} onClick={()=>setKeyboard(k.id)}><MenuTick on={keyboard===k.id}/>{k.label}</button>)}<button role="menuitemcheckbox" type="button" aria-checked={showKeyboard} onClick={()=>setShowKeyboard(v=>!v)}><MenuTick on={showKeyboard}/>Show keyboard</button><button role="menuitemcheckbox" type="button" aria-checked={showMouse} onClick={()=>setShowMouse(v=>!v)}><MenuTick on={showMouse}/>Show mouse</button></>}
        {petMenuTab==='resize'&&<><label className="l3-pet-size-label">Size: {petState.size??100}%<input aria-label="Desktop pet size" type="range" min={50} max={180} step={5} value={petState.size??100} onChange={e=>window.api?.petSize(Number(e.target.value))}/></label><div className="l3-pet-size-presets">{[50,75,100,125,150,180].map(n=><button key={n} type="button" aria-pressed={(petState.size??100)===n} onClick={()=>window.api?.petSize(n)}>{n}%</button>)}</div></>}
        <button role="menuitem" type="button" onClick={closePetMenu}>Close menu</button>
      </div>}
      {petReminder&&<button className="l3-pet-reminder" onClick={()=>{changeMode('panel');showPage('tasks')}}><Icon name="bell" size={16}/><span>{petReminder}</span></button>}
      {!petMenu&&petEdges()}
    </div> : <div className="l3-window" inert={modalOpen}>
      <header className="l3-header">
        <div className="l3-brand drag-handle" onDoubleClick={() => void toggleMaximize()}><span className="l3-brand-icon"><Icon name="sparkle" size={26}/></span><b>LUMI</b><small>cognitive companion</small><span className="l3-header-glitter">✦</span></div>
        <div className="l3-header-actions">
          <button type="button" onClick={() => changeMode('pet')}><Icon name="monitor" size={18}/> Desktop pet</button>
          <button type="button" onClick={() => setMovieMode(v => !v)} aria-pressed={movieMode}><Icon name="play" size={17}/> {movieMode ? 'Movie mode on' : 'Movie mode'}</button>
          <button type="button" aria-label="Minimize" onClick={() => window.api?.minimizeWindow()} className="l3-window-small"><Icon name="minus" size={20}/></button>
          <button type="button" aria-label={maximized ? 'Restore window' : 'Maximize window'} title={maximized ? 'Restore window' : 'Maximize window'} className="l3-window-small l3-maximize" onClick={() => void toggleMaximize()}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">{maximized ? <><path d="M8 5h11v11h-4"/><rect x="5" y="9" width="10" height="10" rx="1"/></> : <rect x="5" y="5" width="14" height="14" rx="1"/>}</svg></button>
          <button type="button" aria-label="Close LUMI" onClick={() => window.api?.closeWindow()} className="l3-window-small"><Icon name="close" size={20}/></button>
        </div>
      </header>
      <div className="l3-layout">
        <nav className="l3-sidebar" aria-label="Main navigation">
          <div className="l3-nav-items">{pages.map(item =>
            <button type="button" key={item.id} className={'l3-nav-btn' + (page === item.id ? ' active' : '')} title={item.label}
              aria-current={page === item.id ? 'page' : undefined} onClick={() => showPage(item.id)}>
              <Icon name={item.icon} size={23}/><span>{item.label}</span>
            </button>)}</div>
          <div className="l3-side-cloud" aria-hidden="true"><svg viewBox="0 0 210 145" preserveAspectRatio="xMinYMax meet"><path d="M-8 130Q-4 103 17 111Q13 84 37 82Q43 61 67 77Q79 45 108 58Q135 49 145 88Q165 78 177 104Q199 100 213 145H-8Z" fill="#fff8de" stroke="#8174c8" strokeWidth="3"/><path d="M-10 145V120Q6 106 25 127Q36 100 58 124Q80 100 100 128Q118 115 138 136Q159 117 183 145Z" fill="#d9c6ff"/><path d="m48 26 5 13 13 5-13 5-5 13-5-13-13-5 13-5Z" fill="#ffe69c" stroke="#8370c8" strokeWidth="2.5"/><path d="m82 54 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#fff1b7" stroke="#8370c8" strokeWidth="2"/></svg></div>
        </nav>
        <main ref={mainArea} className={'l3-main l3-page-'+(page==='life'?'calendar l3-page-life':page)}>
          {journalNotice>0&&<div className="journal-saved-toast" role="status">Journal saved</div>}
          {alert && <div className={'l3-toast'+(alertDone?' ok':alert.startsWith('🔔')?'':' warn')} role="status">{alert}<button type="button" onClick={() => setAlert('')} aria-label="Dismiss"><Icon name="close" size={15}/></button></div>}
          {page === 'home' && <div className="l3-home">
            {intro&&<section className="l3-intro" aria-label="Welcome to LUMI"><div><strong>Welcome to LUMI</strong><p>Choose a look and a companion, then add your first task. Everything stays on this computer until you decide otherwise.</p></div><button onClick={()=>{setIntro(false);localStorage.setItem('lumi-intro-dismissed','1');showPage('style')}}>Get started</button><button onClick={()=>{setIntro(false);localStorage.setItem('lumi-intro-dismissed','1')}} aria-label="Dismiss welcome">Skip</button></section>}
            {environmentInUse&&<EnvironmentOverview env={environment} onDetails={()=>{showPage('reasoning');setReasoningTab('environment')}}/>}
            <section className={'lh-hero '+phase+(homePetShown?'':' no-pet')} aria-label="Chat with LUMI">
              <HomeSky/>
              <button type="button" className="lh-open" onClick={() => showPage('chat')}>Open chat <Icon name="chevron-right" size={14}/></button>
              {homePetShown&&<div ref={homePet} className={'lh-pet activity-'+petActivity.toLowerCase()}>
                <span className="l3-star-deco deco-a">✦</span><span className="l3-star-deco deco-b">✧</span>
                <button type="button" className="l3-portrait-action" draggable title="Drag to move LUMI onto the desktop" aria-label="Open desktop pet from companion" onDragStart={event=>{portraitDrag.current=true;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-lumi-companion','lumi');const canvas=event.currentTarget.querySelector('canvas');if(canvas)event.dataTransfer.setDragImage(canvas,canvas.clientWidth/2,canvas.clientHeight/2)}} onDragEnd={()=>{changeMode('pet',true);window.setTimeout(()=>{portraitDrag.current=false},250)}} onClick={()=>{if(!portraitDrag.current)changeMode('pet')}}><Portrait character={character} mood={petMood} live signal={reactionSignal}/></button>
                {charm&&<span aria-label="Companion accessory" className="daily-charm">{charm}</span>}{growthPulse>0&&growth.value.enabled&&growth.value.animate&&<span className="daily-celebrate" key={growthPulse} aria-hidden="true">✦</span>}
              </div>}
              <div className="lh-who" ref={pickerBox}><strong>{companionName(character)}</strong><button type="button" aria-expanded={dailyTool==='growth'} onClick={()=>setDailyTool(old=>old==='growth'?null:'growth')}><Icon name="star" size={14}/>{growth.value.enabled?'Level '+growthScore.level:'Growth'}</button><button type="button" aria-expanded={picking} onClick={()=>setPicking(v=>!v)}><Icon name="palette" size={14}/>Switch</button>
                {picking&&<div className="lh-picker" role="dialog" aria-label="Switch companion and keyboard"><h3>Companion</h3><div className="l3-characters">{characterIds.map(char=><button type="button" key={char} title={companionName(char)} aria-label={'Choose '+companionName(char)} aria-pressed={character===char} className={'l3-character-choice'+(character===char?' selected':'')} onClick={()=>setCharacter(char)}><div className="l3-mini-portrait"><Portrait character={char}/></div></button>)}</div><h3>Keyboard</h3><div className="l3-keyboard-choices">{keyboardSkins.map(k=><button type="button" key={k.id} title={k.label} aria-label={'Choose '+k.label} aria-pressed={keyboard===k.id} className={keyboard===k.id?'selected':''} onClick={()=>setKeyboard(k.id)}><KeyboardArt keyboard={k.id}/></button>)}</div><button type="button" className="lh-more" onClick={()=>{setPicking(false);showPage('characters')}}>All characters and keyboards <Icon name="chevron-right" size={14}/></button></div>}
              </div>
              {phase==='live'?liveStage:phase==='talking'?<div ref={homeChatThread} className="l3-home-chat-feed" role="log" aria-label="Conversation with LUMI">{chatMessages}</div>:<h2 className="lh-ask">What would you like to work on today?</h2>}
              <div className="lh-talk">
                {chatVoiceFeedback}
                {(chatBusy||petActivity==='Speaking'&&!liveActive)&&<div className="l3-home-chat-utility">{chatBusy&&<button type="button" onClick={()=>void window.api.aiCancel()}>Cancel response</button>}{petActivity==='Speaking'&&!liveActive&&<button type="button" onClick={stopSpeaking} title="Stop speaking" aria-label="Stop speaking"><Icon name="volume" size={15}/></button>}</div>}
                {composer}
                {phase==='live'?<p className="lh-note"><Icon name="cloud" size={14}/>Your voice goes to the cloud · 3 minutes at most</p>:phase==='rest'&&voiceState==='idle'&&suggestions}
              </div>
              {chatConsentDialog}
            </section>
            <div className="lh-quick" role="group" aria-label="Quick entries">
              <button type="button" className="q-task" onClick={()=>openTask(dayKey(now))}><i><Icon name="plus"/></i>New task</button>
              <button type="button" className="q-focus" onClick={()=>showPage('focus')}><i><Icon name="clock"/></i>{preferences.focusPausedSeconds?'Paused':remainingSeconds(preferences)>0?'Focusing':'Focus'}</button>
              <button type="button" className="q-water" title={waterToday.water+' of '+waterToday.target+' mL'} disabled={activityLog.busy} onClick={()=>void activityLog.change({kind:'water',ml:250})}><i style={{'--done':Math.min(100,100*waterToday.water/waterToday.target)+'%'} as React.CSSProperties}><Icon name="droplet"/></i>Water +250</button>
              <button type="button" className="q-journal" onClick={()=>openLetterOf(today)}><i><Icon name="letter"/></i>Journal</button>
              <button type="button" className="q-photo" onClick={()=>{selectDate(new Date());showPage('life')}}><i><Icon name="image"/></i>Photo</button>
              <button type="button" className="q-bell" onClick={()=>showPage('reminders')}><i><Icon name="bell"/></i>Reminder</button>
              <button type="button" className="q-plan" aria-expanded={dailyTool==='plan'} onClick={()=>setDailyTool(old=>old==='plan'?null:'plan')}><i><Icon name="list"/></i>Smart plan</button>
              <button type="button" className="q-chart" aria-expanded={dailyTool==='insights'} onClick={()=>setDailyTool(old=>old==='insights'?null:'insights')}><i><Icon name="chart"/></i>My insights</button>
            </div>
            {dailyTool&&<div className="daily-tools">{dailyTool==='plan'&&<SmartPlan tasks={tasks} activities={activityLog.entries} today={today} now={now.getTime()} quietStart={preferences.quietHoursEnabled?preferences.quietHoursStart:undefined} quietEnd={preferences.quietHoursEnabled?preferences.quietHoursEnd:undefined} focusUntil={preferences.focusUntil} openTimeline={()=>{selectDate(new Date());setView('timeline');showPage('calendar')}}/>}{dailyTool==='growth'&&<GrowthPanel growth={growth} score={growthScore} today={today} celebrate={()=>{setGrowthPulse(v=>v+1);setReactionSignal(v=>v+1)}}/>}{dailyTool==='insights'&&<Insights data={historyData} now={now.getTime()} ready={history.ready&&!activityLog.busy} error={history.error||activityLog.error}/>}</div>}
            <div className="lh-grid">
              <section className="l3-card l3-focus">
                <div className="l3-card-heading"><Icon name="star" size={22}/><h2>Today&apos;s Focus</h2><span>{finishedCount>0&&<>{finishedCount}/{focus.length} &middot; </>}{prettyDay(now)}</span><button type="button" onClick={() => showPage('tasks')}>All tasks <Icon name="chevron-right" size={15}/></button></div>
                <div className="l3-card-content">
                  {dueToday.map(t => <FocusRow key={t.id} task={t} onCheck={toggleTask} onWhy={openReasoning} onEdit={openEditTask}/>)}
                  {!dueToday.length&&<div className="l3-empty">Nothing due today. Enjoy a little breathing room.</div>}
                  {!!earlier.length&&<button type="button" className="lh-earlier" aria-expanded={showEarlier} onClick={()=>setShowEarlier(v=>!v)}><Icon name="clock" size={15}/><span>{earlier.length} earlier {earlier.length===1?'task is':'tasks are'} still waiting</span><b>{showEarlier?'Hide':'Show'}</b><Icon name="chevron-right" size={14}/></button>}
                  {showEarlier&&earlier.map(t => <FocusRow key={t.id} task={t} onCheck={toggleTask} onWhy={openReasoning} onEdit={openEditTask}/>)}
                </div>
              </section>
              <section className="l3-card l3-upcoming">
                <div className="l3-card-heading"><Icon name="bell" size={22}/><h2>Upcoming</h2><button type="button" onClick={() => showPage('calendar')}>Calendar <Icon name="chevron-right" size={14}/></button></div>
                <div className="l3-upcoming-items">{upcoming.length ? upcoming.filter(t=>dayOf(t.dueAt)!==today).slice(0,3).map(t =>
                  <button type="button" key={t.id} className="l3-upcoming-item" onClick={()=>openEditTask(t)}>
                    <span className="l3-upcoming-dot"/><strong>{t.title}</strong><small>{nearDay(t.dueAt)} · {prettyTime(t.dueAt)}</small>
                  </button>) : <div className="l3-empty">Nothing coming up yet.</div>}</div>
              </section>
              <Planner today={today} remind={()=>showPage('reminders')} open={view=>{setTaskView(view);showPage('tasks')}}/>
              <WaterCard log={activityLog} day={today}/>
              <MemoriesCard album={todayAlbum} day={today} open={()=>{selectDate(new Date());showPage('life')}}/>
              <TimelineCard log={activityLog} day={today} tasks={sorted} journals={todayAlbum.entries} photos={todayAlbum.photos} onTask={openEditTask} onCheck={toggleTask} onJournal={()=>openLetterOf(today)} onPhotos={()=>{selectDate(new Date());showPage('life')}}/>
              <div className="lh-side">
              <section className="l3-card l3-insight">
                <div className="l3-card-heading compact"><Icon name="bulb"/><h2>Insight</h2><button type="button" onClick={() => {showPage('reasoning');setReasoningTab('task')}}>Open reasoning <Icon name="chevron-right" size={14}/></button></div>
                <div className="l3-insight-body"><span className="l3-insight-art" aria-hidden="true"><svg viewBox="0 0 110 120"><g transform="rotate(-9 55 60)"><rect x="20" y="14" width="75" height="96" rx="8" fill="#fffdfa" stroke="#7562bd" strokeWidth="4"/><path d="M38 25h36" stroke="#b39cf1" strokeWidth="9" strokeLinecap="round"/><path d="m33 46 6 6 9-13m-15 31 6 6 9-13m-15 30 6 6 9-13" stroke="#7c9ce9" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/><path d="M57 46h24M57 70h24M57 93h24" stroke="#bcaaef" strokeWidth="6" strokeLinecap="round"/></g><path d="m8 19 4 8 8 4-8 4-4 8-4-8-8-4 8-4Z" fill="#ffe2a0" stroke="#ad83ca" strokeWidth="2"/><path d="m95 9-4 13m11-5-6 9" stroke="#ef9bc4" strokeWidth="5" strokeLinecap="round"/></svg></span>
                  <div><strong>{tasks.length ? 'Your plan is taking shape!' : 'Plan a smarter day!'}</strong>
                  <p>{tasks.length ? 'LUMI can show the fuzzy rules behind your task priorities. View Reasoning to understand each recommendation.'
                    : 'Create a task to get a real, explainable priority recommendation from LUMI.'}</p></div></div>
                <div className="l3-insight-tags"><span><Icon name="tick" size={13}/> Explainable priorities</span><span><Icon name="edit" size={13}/> You always decide</span></div>
              </section>
                {!environmentInUse&&<EnvironmentOverview env={environment} onDetails={()=>{showPage('reasoning');setReasoningTab('environment')}}/>}
              </div>
            </div>
          </div>}
          {(page === 'journal' || letterDirty) && <section className="l3-page-box" hidden={page!=='journal'}>
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name="letter" size={23}/><div><h1>My Journal</h1><small>{prettyDay(letterDay,{weekday:'long',month:'long',day:'numeric'})}</small></div></div></div>
            {letterAlbum.ready?<Journal day={letterDay} album={letterAlbum} entries={letterAlbum.entries} tasks={tasks} activities={activityLog.entries} changed={letterAlbum.letterChanged} onSaved={()=>setJournalNotice(Date.now())} onDirty={setLetterDirty} go={setLetterDay}/>:<p className="l3-page-subtitle">{letterAlbum.error||'Opening your letters…'}</p>}
          </section>}
          {page === 'reminders' && <section className="l3-page-box">
            <RemindersPage companion={<CompanionArt character={character} live letter signal={reactionSignal} fallback={null}/>} notifications={preferences.notificationsEnabled} settings={()=>showSetting('section-reminders')} onDone={()=>setReactionSignal(v=>v+1)} next={upcomingReminders.slice(0,6).map(({task:t,at,n})=>({id:t.id+'-'+n,title:t.title,at,due:t.dueAt,early:n>0?reminderLabel(n):'',open:()=>openEditTask(t)}))}/>
          </section>}
          {(page === 'calendar' || page === 'life') && <div className="l3-calendar-page">
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name={page==='life'?'image':'calendar'} size={23}/><div><h1>{page==='life'?'Life album':'My Schedule'}</h1><small>{prettyDay(selectedDay,{weekday:'long',month:'long',day:'numeric'})}</small></div></div></div>
            <div className="l3-calendar-layout">{calendar}
              {galleryOpen&&album.photos.some(p=>p.day===galleryOpen.day)&&<DayGallery day={galleryOpen.day} photos={album.photos.filter(p=>p.day===galleryOpen.day)} origin={galleryOpen} close={()=>setGalleryOpen(undefined)}/>}
              <div className="l3-calendar-details">
                {page==='life'?<LifePanel album={album} day={selectedDay} open={()=>openLetterOf(selectedDay)} go={key=>selectDate(new Date(key+'T12:00'))} setupSync={()=>showSetting('section-sync')}>
                  <TimelineCard log={activityLog} day={selectedDay} tasks={sorted} journals={album.entries} photos={album.photos.filter(p=>p.day===selectedDay)} onTask={openEditTask} onCheck={toggleTask} onJournal={()=>openLetterOf(selectedDay)} onPhotos={()=>undefined}/></LifePanel>
                  :shownView==='timeline'?<WaterCard log={activityLog} day={selectedDay}/>:<>
                <Card icon="calendar" title={prettyDay(selectedDay)} className="l3-day-details" side={<span>{dayTasks.length} {dayTasks.length===1?'task':'tasks'}</span>}>
                  <div className="lc-stack">{dayTasks.map(t=><FocusRow key={t.id} task={t} onCheck={toggleTask} onWhy={openReasoning} onEdit={openEditTask}/>)}{!dayTasks.length&&<p className="lc-empty">No tasks for this day.</p>}</div>
                  <button className="l3-outline-action lc-wide" type="button" onClick={() => openTask(selectedDay)}><Icon name="plus" size={16}/> Add to this day</button>
                </Card>
                <Card icon="bell" title="Upcoming reminders" className="l3-reminders">
                  <div className="lc-stack">{upcomingReminders.slice(0,5).map(({task:t,at,n})=><button type="button" className="lc-note l3-reminder-note" key={t.id+'-'+n} onClick={()=>openEditTask(t)}><span>{t.title}</span><small>{dayOf(at)===today?'Today':prettyDay(at)} · {prettyTime(at)}{n>0?' · '+reminderLabel(n)+' before':''}</small></button>)}{!upcomingReminders.length&&<p className="lc-empty">No upcoming reminders.</p>}</div>
                  <button type="button" className="lc-link" onClick={()=>{showPage('reasoning');setReasoningTab('demo')}}>Why does LUMI remind me then?<Icon name="chevron-right" size={14}/></button>
                </Card>
                </>}
              </div>
            </div>
          </div>}
          {page === 'tasks' && <section className="l3-page-box">
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name="check" size={23}/><h1>My Tasks</h1></div>{(taskView==='list'||taskView==='board')&&<button type="button" className="l3-primary-btn" onClick={() => openTask(dayKey(now))}><Icon name="plus" size={18}/> New task</button>}</div>
            <div className="lp-view-switch">{(['list','board','Goals','Habits','Memos'] as const).map(v=><button key={v} className={taskView===v?'active':''} onClick={()=>{setTaskView(v);setFilter('all')}} aria-pressed={taskView===v}>{v==='list'?'List':v==='board'?'Board':v}</button>)}</div>
            {taskView!=='list'&&taskView!=='board'&&<p className="l3-page-subtitle">{taskView==='Goals'?'Set a target date or leave it open. Goals stay here until you remove them.':taskView==='Habits'?'Check in each day. The last seven days are shown below.':'Pin important notes to Home.'}</p>}
            {taskView!=='list' && taskView!=='board' ? <Planner key={taskView} view={taskView} today={today}/> : <>
            <div className="l3-task-toolbar"><div className="l3-task-filters">{(['all','pending','completed'] as const).map(f => <button type="button" key={f}
              onClick={() => setFilter(f)} className={filter === f ? 'active' : ''}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div>
              <label className="l3-task-search"><Icon name="search" size={16}/><input type="search" value={taskSearch}
                onChange={event => setTaskSearch(event.target.value)} placeholder="Search tasks" aria-label="Search tasks"/></label>
              <label className="l3-task-sort">Sort by <select value={taskSort} onChange={event => setTaskSort(event.target.value as typeof taskSort)} aria-label="Sort tasks">
                <option value="due">Deadline</option><option value="priority">Priority</option><option value="created">Newest added</option>
              </select></label>
            </div>
            {taskView==='board'?<TaskBoard tasks={taskList} onMove={moveWorkflow} onOpen={openEditTask}/>:<div className="l3-task-list">{taskList.length ?
              taskList.map(t =>
                <div className="l3-task-management" key={t.id}><MiniTask task={t} onCheck={toggleTask} onWhy={openReasoning} onEdit={openEditTask}/>{!t.demo && <div className="l3-task-actions">
                  <button type="button" onClick={()=>openEditTask(t)} aria-label={'Reminder for '+t.title}><Icon name="bell" size={15}/> {(n=>n?n+(n===1?' reminder':' reminders'):'No reminder')((t.reminderOffsets??(t.remindMinutes===0?[]:[t.remindMinutes])).length)}</button>
                  <button type="button" onClick={() => void removeTask(t)} aria-label={'Delete '+t.title} title="Delete task"><Icon name="trash" size={17}/></button>
                </div>}</div>) : <div className="l3-empty large">{tasks.length?'No tasks match this view.':'No tasks yet. Add the first one and LUMI will suggest a priority.'}</div>}</div>
            }</>}
          </section>}
          {page === 'focus' && <section className="l3-page-box">

            <FocusClock focus={preferences} onAction={focusAction} pet={<Portrait character={character} mood={remainingSeconds(preferences)>0&&!!preferences.focusUntil?'focus':'idle'} live signal={reactionSignal}/>}/>
          </section>}
          {page === 'reasoning' && <section className="l3-page-box">
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name="sparkle" size={23}/><h1>Reasoning</h1></div><span className="l3-soft-badge">Rule-Based + Fuzzy Logic</span></div>
            <div className="l3-env-tabs"><button type="button" className={"l3-env-tab "+(reasoningTab==='task'?'active':'')} aria-pressed={reasoningTab==='task'} onClick={()=>setReasoningTab('task')}>Task priorities</button><button type="button" className={"l3-env-tab "+(reasoningTab==='environment'?'active':'')} aria-pressed={reasoningTab==='environment'} onClick={()=>setReasoningTab('environment')}>Environment</button><button type="button" className={"l3-env-tab "+(reasoningTab==='demo'?'active':'')} aria-pressed={reasoningTab==='demo'} onClick={()=>setReasoningTab('demo')}>Reminder demo</button></div>
            <ReasoningBoundary key={reasoningTab} onBack={()=>setReasoningTab('task')}>
            {reasoningTab==='demo'?<ReminderDemo/>:reasoningTab==='environment'?<EnvironmentPanel env={environment}/>:<>
            {!tasks.length?<div className="l3-reason-empty"><div className="l3-reason-empty-icon"><Icon name="bulb" size={36}/></div><h2>See a real priority decision</h2><p>There are no saved tasks yet. Create a task, enter its deadline, importance and estimated work, then confirm it. LUMI will calculate its priority and explain the rules here.</p><div className="l3-reason-inputs"><span><Icon name="calendar" size={18}/> Deadline</span><span><Icon name="star" size={18}/> Importance</span><span><Icon name="clock" size={18}/> Workload</span></div><div className="l3-reason-empty-actions"><button type="button" className="l3-primary-btn" onClick={()=>openTask(dayKey(now))}><Icon name="plus" size={16}/> Create a task</button><button type="button" className="l3-env-tab" onClick={()=>setReasoningTab('demo')}>Explore a fictional reminder</button></div></div>:<div className="l3-reason-layout"><Card icon="list" title="Your tasks" className="l3-reason-tasks"><div className="lc-stack">
              {tasks.length ? tasks.map(t => <button type="button" key={t.id} className={'l3-reason-pick'+(selectedReasoning===t.id?' active':'')}
                onClick={() => void openReasoning(t)}><span>{t.title}</span><span className={'l3-priority p-'+priorityOf(t).toLowerCase().replace(' ','-')}>{priorityOf(t)}</span></button>) :
                <div className="l3-empty">Create a task first to generate a decision trace.</div>}
            </div></Card><div className="l3-decision-box">
              {reason ? <ReasoningDetail task={tasks.find(t=>t.id===selectedReasoning)} decision={reason} reminder={reminderContext}/> :
                <div className="l3-empty large"><Icon name="bulb" size={40}/> Choose a task to see how its priority was worked out.</div>}
            </div></div>}</>}
            </ReasoningBoundary>
          </section>}
          {page === 'chat' && <section className="l3-page-box l3-chat-page">
            <div className="l3-page-heading l3-chat-heading"><div className="l3-cloud-title"><Icon name="chat" size={23}/><h1>Chat with LUMI</h1></div><div className="l3-chat-routing"><select aria-label="Chat mode" title="Smart: eligible public messages may use cloud after consent. Private: fully on-device." value={smartMode?'hybrid':'offline'} disabled={!aiStatus||modeBusy||chatBusy||voiceState!=='idle'} onChange={e=>void changeAIMode(e.target.value as AIMode)}><option value="hybrid">Smart Mode</option><option value="offline">Private Mode</option></select></div></div>
            {phase==='live'?liveStage:phase==='rest'?<div className="l3-chat-rest"><div className="lh-pet"><Portrait character={character} mood={petMood} live signal={reactionSignal}/></div><h2 className="lh-ask">What would you like to work on today?</h2>{suggestions}</div>:<div className="l3-chat-feed" aria-live="polite">{chatMessages}<div ref={chatEnd}/></div>}
            {chatVoiceFeedback}
            {composer}
            <div className="l3-cloud-consent l3-chat-utility"><span className="l3-chat-place"><Icon name={smartMode&&(cloudApproved||liveActive)?'cloud':'lock'} size={14}/>{liveActive?'Live: your voice goes to the cloud, 3 minutes at most':!smartMode?'Private: everything stays on this device':cloudApproved?'Smart: public questions may use the cloud in this chat':'Smart: LUMI asks before it uses the cloud'}</span><button type="button" disabled={modeBusy||chatBusy||voiceState!=='idle'} onClick={()=>showSetting('lumi-gemini-connection')}>AI settings</button><button type="button" disabled={liveActive||modeBusy||chatBusy||voiceState!=='idle'} onClick={()=>setShowArchive(true)}>Saved chats</button><button type="button" disabled={liveActive||modeBusy||chatBusy||voiceState!=='idle'} onClick={()=>{if(window.confirm('Clear this conversation and pending drafts?'))void window.api.aiResetChat().then(()=>{liveCursor.current={};setMessages([{id:messageCounter.current++,who:'lumi',text:'New conversation. How can I help?'}]);setChatInput('');setVoiceDraft(undefined);void window.api.aiStatus().then(setAIStatus);setChatPending(false);setChatConfirmable(false);setUndoAvailable(false)})}}>Clear chat</button>{chatBusy&&<button type="button" onClick={()=>void window.api.aiCancel()}>Cancel response</button>}</div>
            {chatConsentDialog}
            {showArchive&&<ChatArchivePanel messages={messages} onClose={()=>setShowArchive(false)} onRestore={restoreArchive}/>}
            <div className="l3-chat-options"><label>Voice language <select value={voiceLanguage} onChange={event=>setVoiceLanguage(event.target.value as typeof voiceLanguage)} disabled={liveActive||modeBusy||voiceState!=='idle'}><option value="auto">Auto detect</option><option value="en">English</option><option value="zh">Mandarin</option></select></label><span>{liveActive?'':preferences.autoCreateVoice?'Auto-create voice tasks enabled':'Confirm task drafts · Local voice input'}</span><button type="button" onClick={stopSpeaking} title="Stop speaking" aria-label="Stop speaking"><Icon name="volume" size={16}/></button></div>
          </section>}
          {page === 'characters' && <section className="l3-page-box">
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name="bunny" size={23}/><h1>Companion Collection</h1></div></div>
            <div className="l3-character-gallery">{characterIds.map(char =>
              <button key={char} type="button" onClick={() => setCharacter(char)} className={'l3-character-card'+(character===char?' selected':'')}>
                <div className="l3-gallery-picture"><Portrait character={char} live={character===char} mood="idle" signal={character===char?reactionSignal:0}/></div><strong>{companionName(char)}</strong><span>{companions.find(c=>c.id===char)?.about}</span>
                {character===char && <em><Icon name="tick" size={14} strokeWidth={2.6}/> With you now</em>}</button>)}</div>
            <div className="lumi-keyboard-toolbar"><div><h3 className="lumi-keyboard-heading">Keyboard collection</h3><p className="lumi-keyboard-privacy">LUMI types along while the desktop pet is open. Keys are only drawn, never kept.</p></div><div className="l3-accessory-controls"><label className="lumi-follow-control"><input type="checkbox" checked={followTyping} onChange={e=>setFollowTyping(e.target.checked)}/> Follow typing</label><label><input type="checkbox" checked={showKeyboard} onChange={e=>setShowKeyboard(e.target.checked)}/> Show keyboard</label><label><input type="checkbox" checked={showMouse} onChange={e=>setShowMouse(e.target.checked)}/> Show mouse</label></div></div>
            <div className="lumi-keyboard-gallery">{keyboardSkins.map(k=><button key={k.id} type="button" className={'lumi-keyboard-card'+(keyboard===k.id?' selected':'')} aria-pressed={keyboard===k.id} onClick={()=>setKeyboard(k.id)}><KeyboardArt keyboard={k.id}/><strong>{k.label}</strong><small>{k.description}</small></button>)}</div>
            <button type="button" className="l3-primary-btn" onClick={() => changeMode('pet')}><Icon name="monitor" size={18}/> Try desktop pet</button>
            <Card icon="star" title="Growing together"><div className="lc-inline"><p>{growth.value.enabled?'Level '+growthScore.level+' · '+growthScore.points+' stars. '+(growthNext?'Next accessory at '+growthNext.points+' stars.':'Every accessory is unlocked.'):'Finished tasks and habits can earn stars and small accessories.'}</p><button type="button" className="l3-outline-action" onClick={()=>{setDailyTool('growth');showPage('home')}}><Icon name="star" size={16}/>{growth.value.enabled?'Accessories and growth':'Turn on companion growth'}</button></div></Card>
          </section>}
          {page === 'style' && <section className="l3-page-box">
            <div className="l3-page-heading"><div className="l3-cloud-title"><Icon name="settings" size={23}/><h1>Settings</h1></div></div>
            <div className="l3-settings-tabs"><button className="l3-privacy-tab" aria-pressed={settingsTab==='general'} onClick={()=>setSettingsTab('general')}>General settings</button><button className="l3-privacy-tab" aria-pressed={settingsTab==='privacy'} onClick={()=>setSettingsTab('privacy')}>Privacy &amp; Data</button></div>
            {settingsTab==='privacy'?<><PrivacyPanel key={privacyRefresh} ai={aiStatus} onAI={setAIStatus} onChanged={onDataChanged} onArchives={()=>setShowArchive(true)} blocked={chatBusy||liveActive||voiceState!=='idle'}/>{showArchive&&<ChatArchivePanel messages={messages} onClose={()=>{setShowArchive(false);setPrivacyRefresh(v=>v+1)}} onRestore={async entry=>{await restoreArchive(entry);showPage('chat')}}/>}</>:<>
            <div className="l3-settings-grid"><div>
            <GettingStarted hasTask={tasks.length>0} go={place=>{if(place==='characters')showPage('characters');else if(place==='task')openTask(dayKey(now));else showSetting('section-'+place)}}/>
            <section><h3 className="l3-setting-label"><Icon name="palette" size={18}/>Appearance</h3>
            <div className="l3-preferences"><div className="l3-skin-picker" role="group" aria-label="LUMI skin">{skins.map(item=><button key={item.id} type="button" className="l3-skin-option" aria-label={item.name} aria-pressed={skin===item.id} onClick={()=>setSkin(item.id)}><span className={'l3-skin-preview '+item.id} data-skin={item.id} aria-hidden="true"><i/><b/><span><em/><em/></span></span><strong>{item.name}</strong><small>{item.about}</small></button>)}</div>
              <label className="l3-pref-toggle"><span><strong>Companion on Home</strong><small>Sits above the chat, and beside it while you talk. Turn it off for a calmer Home.</small></span><input type="checkbox" checked={homePetShown} onChange={e=>setHomePetShown(e.target.checked)}/></label><button type="button" className="l3-outline-action" onClick={()=>showPage('characters')}><Icon name="bunny" size={17}/>Companion and keyboard</button></div></section>
            <DataPlace/>
            <section id="section-reminders">
            <h3 className="l3-setting-label"><Icon name="bell" size={18}/>Knowledge Base · Reminders</h3>
            <div className="l3-preferences"><TrayToggle/></div>
            <form className="l3-preferences" onSubmit={event => { event.preventDefault(); void savePreferences() }}>
              <p className="l3-page-subtitle">LUMI follows these rules when it decides whether a reminder may interrupt you. They are stored encrypted on this computer.</p>
              <label className="l3-pref-toggle">
                <span><strong>Desktop notifications</strong><small>Show reminders for confirmed tasks.</small></span>
                <input type="checkbox" checked={preferences.notificationsEnabled}
                  onChange={event => editPreferences({notificationsEnabled: event.target.checked})}/>
              </label>
              <label className="l3-pref-toggle">
                <span><strong>Quiet hours</strong><small>Defer notifications during this period.</small></span>
                <input type="checkbox" checked={preferences.quietHoursEnabled}
                  onChange={event => editPreferences({quietHoursEnabled: event.target.checked})}/>
              </label>
              <div className="l3-pref-fields">
                <label>Quiet hours start <input type="time" value={preferences.quietHoursStart}
                  disabled={!preferences.quietHoursEnabled}
                  onChange={event => editPreferences({quietHoursStart: event.target.value})}/></label>
                <label>Quiet hours end <input type="time" value={preferences.quietHoursEnd}
                  disabled={!preferences.quietHoursEnabled}
                  onChange={event => editPreferences({quietHoursEnd: event.target.value})}/></label>
                <label>Default reminder <select value={preferences.defaultReminderMinutes}
                  onChange={event => editPreferences({defaultReminderMinutes: Number(event.target.value)})}>
                  <option value={0}>Off</option><option value={10}>10 minutes</option><option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option><option value={120}>2 hours</option><option value={180}>3 hours</option><option value={1440}>1 day</option>
                </select></label>
              </div>
              <label className="l3-pref-toggle"><span><strong>Context-aware reminders</strong><small>Consider deadlines, fuzzy priority and focus sessions.</small></span><input type="checkbox" checked={preferences.contextualReminders} onChange={e=>editPreferences({contextualReminders:e.target.checked})}/></label>
              <p className="l3-pref-note">Voice edits and deletions always require confirmation. Clear new voice tasks can be saved automatically when enabled.</p>
              <label className="l3-pref-toggle"><span><strong>Automatically create clear voice tasks</strong><small>Save explicit, complete voice requests locally; ask when details are missing or conflict.</small></span><input type="checkbox" checked={preferences.autoCreateVoice} onChange={e=>editPreferences({autoCreateVoice:e.target.checked})}/></label>
              <label className="l3-pref-toggle"><span><strong>Speak text-chat replies</strong><small>Voice input always receives a spoken response.</small></span><input type="checkbox" checked={preferences.speakReplies} onChange={e=>editPreferences({speakReplies:e.target.checked})}/></label>
              <div className="l3-focus-setting"><strong>Focus session</strong><small>{preferences.focusUntil&&Date.parse(preferences.focusUntil)>now.getTime()?'Active until '+prettyTime(preferences.focusUntil):'Not active'}</small><div className="l3-chat-actions"><button type="button" onClick={()=>void setFocus(25)}>25 min</button><button type="button" onClick={()=>void setFocus(50)}>50 min</button><button type="button" onClick={()=>void setFocus(0)}>End focus</button></div></div>
              <p className="l3-pref-note">If LUMI was closed or in quiet hours, eligible missed reminders can appear after reopening, up to 12 hours after their deadline. Completed tasks never trigger notifications.</p>
              <div className="l3-row"><button type="submit" className="l3-primary-btn" disabled={savingPreferences||!unsavedPreferences}>
                <Icon name="check" size={17}/>{savingPreferences ? 'Saving...' : 'Save preferences'}
              </button><small role="status">{unsavedPreferences?'You have unsaved changes.':'Everything here is saved.'}</small></div>
            </form></section>
            </div><div>
            <SyncPanel/>
            <AISettingsPanel status={aiStatus} onStatus={setAIStatus}/>
            <section>
            <h3 className="l3-setting-label"><Icon name="monitor" size={18}/>What is ready on this computer</h3>
            <div className="l3-connections"><div><Icon name="check"/> SQLite Tasks <span>Local encrypted storage</span></div>
              <div><Icon name="chat"/> AI Conversation <span>{models.chat?'Local model installed':'Offline rules only'}</span></div><div><Icon name="mic"/> Speech recognition <span>{models.voice?'Whisper installed':'Not installed'}</span></div><div><Icon name="volume"/> Local voice <span>{models.tts?'Kokoro ready':'System voice fallback'}</span></div><div><Icon name="monitor"/> ESP32 Hardware <span>{environment.mode==='simulation'?'Simulation':environment.status}</span><button type="button" className="l3-env-tab" onClick={()=>{showPage('reasoning');setReasoningTab('environment')}}>Open environment <Icon name="chevron-right" size={14}/></button></div>
              <div><Icon name="bell"/> Notifications <span>While LUMI is running</span></div></div></section>
            </div></div></>}
          </section>}
        </main>
      </div>
      {!maximized && <div className="l3-resize-system" aria-hidden="true">
        {(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const).map(edge =>
          <div key={edge} className={'l3-resize-zone l3-resize-'+edge}
            onPointerDown={event => resizeStart(event, edge)}
            onPointerMove={resizeMove} onPointerUp={resizeEnd}
            onPointerCancel={resizeEnd} onLostPointerCapture={() => window.api?.resizeEdgeEnd()}/>
        )}
      </div>}
    </div>}
    {mode==='pet'&&petState.dockPreview&&!petState.collapsed&&!quickPet&&<div className={'l3-dock-preview-handle '+petState.dockPreview} aria-hidden="true"><Icon name={petState.dockPreview==='left'?'chevron-right':'chevron-left'} size={12}/></div>}
    {modalOpen && mode!=='pet' && <div className="l3-modal-backdrop" role="presentation" onKeyDown={leaveTaskForm}><div ref={taskForm} className="l3-modal" role="dialog" aria-modal="true" aria-label={editingTaskId ? 'Edit task' : 'Create task'}>
      <div className="l3-modal-heading"><div><Icon name={editingTaskId ? 'edit' : 'star'} size={22}/><h2>{editingTaskId ? 'Edit task' : 'New task'}</h2></div><button type="button" onClick={dismissModal} aria-label="Close form"><Icon name="close"/></button></div>
      {taskEditorContent}
    </div></div>}
  </div>
}