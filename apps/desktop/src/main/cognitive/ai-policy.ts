import { AI_VOICES, LOCAL_VOICES, DEFAULT_AI_SETTINGS, type AISettings } from '../../shared/ai-types.ts'

import {privateContent, publicTextEligible} from '../../shared/chat-routing.ts'
export {privateContent, publicTextEligible}

export function cloudAllowed(settings:AISettings, approved:unknown, text:string):boolean {
  return settings.mode!=='offline' && approved===true && text.trim().length>0 && text.length<=2000 && !privateContent(text)
}
export function validateAISettings(raw:unknown):AISettings {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw new Error('Invalid AI settings.')
  const v={...DEFAULT_AI_SETTINGS,...raw} as AISettings
  if(!['hybrid','online','offline'].includes(v.mode)||!['friendly','playful','professional','calm'].includes(v.personality)||!AI_VOICES.some(x=>x===v.voice)||!['short','balanced','detailed'].includes(v.length)||!LOCAL_VOICES.some(x=>x.id===v.localVoice)||!['friendly','playful','professional','calm'].includes(v.voiceStyle)||![0,30,90].includes(v.memoryRetentionDays)||typeof v.cloudSpeech!=='boolean'||!Number.isFinite(v.speed)||v.speed<0.7||v.speed>1.3||!Number.isInteger(v.dailyLimit)||v.dailyLimit<1||v.dailyLimit>100)throw new Error('Invalid AI settings.')
  return {mode:v.mode,personality:v.personality,voice:v.voice,speed:v.speed,length:v.length,cloudSpeech:v.cloudSpeech,dailyLimit:v.dailyLimit,localVoice:v.localVoice,voiceStyle:v.voiceStyle,memoryRetentionDays:v.memoryRetentionDays}
}
export function personalityPrompt(settings:AISettings):string {
  return 'You are LUMI, a '+settings.personality+' cognitive desktop companion for everyday conversation and study. Respond in the user language, '+settings.length+' length. Answer naturally. You have no access to private tasks, memories or tools that execute changes. Never claim to have changed data or saved a task. Avoid asking for personal information. If a user asks to manage actual tasks, advise switching to private chat.'
}
