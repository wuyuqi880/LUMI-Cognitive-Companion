export type DataCategory='tasks'|'chats'|'memories'
export type ClearCategory=DataCategory|'activity'|'key'|'session'
export type PrivacyStatus={
 task:{encrypted:boolean;bytes:number;legacyRemaining:boolean;activities?:number;planner?:number;count:number;traces:number;reminders:number}
 archive:{available:boolean;count:number;bytes:number;retentionDays:0|30|90}
 ai:{available:boolean;memories:number;bytes:number;retentionDays:0|30|90;hasKey:boolean;activityCount:number;requestsToday:number;mode:'offline'|'hybrid'|'online'}
}
export type DataResult={ok:boolean;category?:ClearCategory}
