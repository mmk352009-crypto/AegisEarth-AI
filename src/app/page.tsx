import React from 'react';
import CommandCenter from '@/components/CommandCenter';
import { getMissionSnapshot } from '@/lib/mission/store';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const initialMission = getMissionSnapshot();
  return <CommandCenter initialMission={initialMission} />;
}
