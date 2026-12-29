export type AIMode = 'hybrid' | 'online' | 'offline'
export type Personality = 'friendly' | 'playful' | 'professional' | 'calm'
export type AISettings = { mode: AIMode; personality: Personality; voice: string; speed: number; length: 'short'|'balanced'|'detailed'; cloudSpeech: boolean; dailyLimit: number; localVoice: number; voiceStyle: Personality; memoryRetentionDays: 0|30|90 }
export type AIActivity = { at: string; type: 'chat'|'speech'|'test'|'live'; status: 'ok'|'failed'; inputTokens?: number; outputTokens?: number }
export type MemoryEntry = { id: string; text: string; createdAt: string }
export type AIStatus = { settings: AISettings; hasKey: boolean; managedAvailable?: boolean; encryptionAvailable: boolean; requestsToday: number; activity: AIActivity[]; memories: MemoryEntry[]; publicSession: boolean }
export type CloudSpeech = { wav: Uint8Array }
export const DEFAULT_AI_SETTINGS: AISettings = {mode:'hybrid',personality:'friendly',voice:'Kore',speed:1,length:'balanced',cloudSpeech:false,dailyLimit:20,localVoice:1,voiceStyle:'friendly',memoryRetentionDays:0}
export const LOCAL_VOICES = [{id:1,name:'Local voice 1'},{id:2,name:'Local voice 2'},{id:3,name:'Local voice 3'}] as const
export const VOICE_SAMPLE = 'Hi! I am LUMI, your little cognitive companion. Let us make today a wonderful day.'
export const AI_VOICES = ['Kore','Aoede','Puck','Leda','Zephyr','Charon'] as const

export type LiveEvent = {type:'ready'|'closed'|'interrupted'|'turn-complete'} | {type:'error';message:string} | {type:'transcript';role:'user'|'assistant';text:string} | {type:'audio';pcm:Uint8Array}
