import { iconPaths, type IconName } from '../../../shared/design/icons'

export type { IconName }

/** One line-icon set for the Windows app and the web app; the shapes live in shared/design. */
export function Icon({ name, size = 19, strokeWidth = 2.1 }: { name: IconName; size?: number; strokeWidth?: number }): React.JSX.Element {
  return <svg className={'l3-icon l3-icon-' + name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconPaths[name] }}/>
}
