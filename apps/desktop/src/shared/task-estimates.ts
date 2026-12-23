/** Conservative, editable estimates for the fuzzy engine; not learned predictions. */
export function estimateTask(title:string):{importance:number;workloadHours:number}{
  if (/\b(exam|final|deadline|submission|submit|urgent)\b|考试|截止|提交|紧急/i.test(title)) return {importance:4,workloadHours:3}
  if (/\b(drink|water|stretch|break|call|email)\b|喝水|休息|打电话|邮件/i.test(title)) return {importance:2,workloadHours:.5}
  if (/\b(assignment|project|report|presentation|revision|study)\b|作业|项目|报告|复习|学习/i.test(title)) return {importance:3,workloadHours:2}
  if (/\b(meeting|appointment)\b|会议|预约/i.test(title)) return {importance:3,workloadHours:1}
  return {importance:3,workloadHours:2}
}
