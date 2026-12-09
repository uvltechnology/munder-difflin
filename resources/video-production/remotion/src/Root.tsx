import {Composition} from 'remotion';
import {LogicaVideo} from './LogicaVideo';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="LogicaVertical" component={LogicaVideo} durationInFrames={420} fps={30} width={1080} height={1920} defaultProps={{title:'Your idea. A clear edit.',detail:'A local video editor for clips, screenshots and product stories.',closing:'Review. Then approve.',label:'EDITOR TEST / NOT POSTED',voice:'sample-voice.wav',footage:''}}/>
    </>
  );
};
