import CyberTerminal, { LabCommand } from './CyberTerminal';

interface Props {
  commands?: LabCommand[];
}

export const TerminalEmulator = ({ commands }: Props) => {
  return <CyberTerminal defaultEnv="linux" labCommands={commands} />;
};

export default TerminalEmulator;
