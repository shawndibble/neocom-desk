import { Panel } from '@/components/ui';
import { FleetSettingsForm } from '@/features/fleets/reimbursement/FleetSettingsForm';

export function FleetDefaultsPanel() {
  return (
    <Panel>
      <FleetSettingsForm />
    </Panel>
  );
}
