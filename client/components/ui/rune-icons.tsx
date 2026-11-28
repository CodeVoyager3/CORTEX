import type { IconComponent } from 'runeicons-react';
import {
  ActivityDuotone as RawActivityDuotone,
  ArrowLeftDuotone as RawArrowLeftDuotone,
  ArrowRightDuotone as RawArrowRightDuotone,
  ChevronDownDuotone as RawChevronDownDuotone,
  ChevronRightDuotone as RawChevronRightDuotone,
  CircleAlertDuotone as RawCircleAlertDuotone,
  CircleCheckDuotone as RawCircleCheckDuotone,
  ClockDuotone as RawClockDuotone,
  CodeDuotone as RawCodeDuotone,
  CodeXmlDuotone as RawCodeXmlDuotone,
  FoldersDuotone as RawFoldersDuotone,
  GitBranchDuotone as RawGitBranchDuotone,
  GitCommitHorizontalDuotone as RawGitCommitHorizontalDuotone,
  GlobeDuotone as RawGlobeDuotone,
  InfoDuotone as RawInfoDuotone,
  Layers2Duotone as RawLayers2Duotone,
  LayoutGridDuotone as RawLayoutGridDuotone,
  MessageSquareTextDuotone as RawMessageSquareTextDuotone,
  PlusDuotone as RawPlusDuotone,
  RefreshCwDuotone as RawRefreshCwDuotone,
  SearchDuotone as RawSearchDuotone,
  ServerCogDuotone as RawServerCogDuotone,
  SparklesDuotone as RawSparklesDuotone,
  SquareArrowOutUpRightDuotone as RawSquareArrowOutUpRightDuotone,
  SunDuotone as RawSunDuotone,
  TerminalDuotone as RawTerminalDuotone,
  Trash2Duotone as RawTrash2Duotone,
  ZapDuotone as RawZapDuotone,
} from 'runeicons-react';

function wrap(Icon: IconComponent, defaultSize = 16) {
  return function RuneGlyph({
    className = '',
    size,
  }: {
    className?: string;
    size?: number;
  }) {
    const resolvedSize =
      size ??
      (className.includes('w-8')
        ? 30
        : className.includes('w-7')
          ? 26
          : className.includes('w-5')
            ? 20
            : className.includes('w-3.5')
              ? 14
              : className.includes('w-3')
                ? 12
                : defaultSize);
    return (
      <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        <Icon size={resolvedSize} />
      </span>
    );
  };
}

export const ActivityDuotone = wrap(RawActivityDuotone);
export const ArrowLeftDuotone = wrap(RawArrowLeftDuotone);
export const ArrowRightDuotone = wrap(RawArrowRightDuotone);
export const ChevronDownDuotone = wrap(RawChevronDownDuotone);
export const ChevronRightDuotone = wrap(RawChevronRightDuotone);
export const CircleAlertDuotone = wrap(RawCircleAlertDuotone);
export const CircleCheckDuotone = wrap(RawCircleCheckDuotone);
export const ClockDuotone = wrap(RawClockDuotone);
export const CodeDuotone = wrap(RawCodeDuotone);
export const CodeXmlDuotone = wrap(RawCodeXmlDuotone);
export const FoldersDuotone = wrap(RawFoldersDuotone);
export const GitBranchDuotone = wrap(RawGitBranchDuotone);
export const GitCommitHorizontalDuotone = wrap(RawGitCommitHorizontalDuotone);
export const GlobeDuotone = wrap(RawGlobeDuotone);
export const InfoDuotone = wrap(RawInfoDuotone);
export const Layers2Duotone = wrap(RawLayers2Duotone);
export const LayoutGridDuotone = wrap(RawLayoutGridDuotone);
export const MessageSquareTextDuotone = wrap(RawMessageSquareTextDuotone);
export const PlusDuotone = wrap(RawPlusDuotone);
export const RefreshCwDuotone = wrap(RawRefreshCwDuotone);
export const SearchDuotone = wrap(RawSearchDuotone);
export const ServerCogDuotone = wrap(RawServerCogDuotone);
export const SparklesDuotone = wrap(RawSparklesDuotone);
export const SquareArrowOutUpRightDuotone = wrap(RawSquareArrowOutUpRightDuotone);
export const SunDuotone = wrap(RawSunDuotone);
export const TerminalDuotone = wrap(RawTerminalDuotone);
export const Trash2Duotone = wrap(RawTrash2Duotone);
export const ZapDuotone = wrap(RawZapDuotone);
