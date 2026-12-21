export type ArchiveMessage={who:'user'|'lumi';text:string}
export type ArchiveEntry={id:string;createdAt:string;title:string;messages:ArchiveMessage[]}
export type ArchiveState={retentionDays:0|30|90;entries:ArchiveEntry[]}
export type ArchiveStatus={available:boolean;state:ArchiveState;error?:string}
