import * as T from 'three';

/** The Riftn mark, seven centimetres tall, drawn from the brand file. */
export function mark() {
  const size = 0.07 / 1175, x = (value: number) => (value - 956.5) * size, y = (value: number) => (825 - value) * size;
  const arm = (side: 1 | -1) => {
    const shape = new T.Shape(), at = (value: number) => side * x(value);
    shape.moveTo(at(878), y(1412)); shape.bezierCurveTo(at(640), y(1345), at(507), y(1180), at(507), y(990));
    shape.lineTo(at(507), y(504)); shape.lineTo(at(597), y(504)); shape.bezierCurveTo(at(640), y(508), at(667), y(545), at(667), y(585));
    shape.lineTo(at(667), y(980)); shape.bezierCurveTo(at(667), y(1090), at(740), y(1190), at(840), y(1232)); shape.bezierCurveTo(at(868), y(1250), at(878), y(1280), at(878), y(1310));
    return shape;
  };
  const bar = new T.Shape();
  bar.moveTo(x(882), y(838)); bar.lineTo(x(882), y(300)); bar.bezierCurveTo(x(882), y(262), x(912), y(238), x(950), y(238));
  bar.lineTo(x(1047), y(238)); bar.lineTo(x(1047), y(776)); bar.bezierCurveTo(x(1047), y(814), x(1015), y(838), x(978), y(838));
  return [arm(1), arm(-1), bar];
}
/** The mark as a thin solid badge. */
export const crest = () => new T.ExtrudeGeometry(mark(), { depth: 0.003, bevelEnabled: false, curveSegments: 8 });
