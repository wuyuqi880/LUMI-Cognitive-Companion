import { homeSky, SKY_BOX } from '../../../shared/design/home-sky'

export function HomeSky(): React.JSX.Element {
  return (
    <div className="lh-sky" aria-hidden="true">
      {homeSky.map((shapes, side) => (
        <svg key={side} viewBox={SKY_BOX} width="260" height="230">
          {shapes.map((shape) => (
            <path key={shape.at} className={shape.name} d={shape.d} transform={shape.at} />
          ))}
        </svg>
      ))}
    </div>
  )
}
