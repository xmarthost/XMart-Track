import { Alert, Box, Tab, Tabs } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import { useAdministrator } from '../common/util/permissions';
import PointsTab from './road/PointsTab';
import ReportsTab from './road/ReportsTab';
import LimitsTab from './road/LimitsTab';
import BroadcastsTab from './road/BroadcastsTab';
import DataTab from './road/DataTab';

const TABS = [
  ['points', 'Cameras & points', PointsTab],
  ['reports', 'Reports', ReportsTab],
  ['limits', 'Speed limits', LimitsTab],
  ['broadcasts', 'Broadcasts', BroadcastsTab],
  ['data', 'Data & settings', DataTab],
];

// Admin page for the smart voice road alerts: camera map, user reports, speed limit table,
// broadcasts (road closed / fog / danger) and server-wide road settings.
const RoadAlertsPage = () => {
  const admin = useAdministrator();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab = TABS.some(([key]) => key === requested) ? requested : 'points';

  const select = (value) => setSearchParams({ tab: value }, { replace: true });

  const Content = TABS.find(([key]) => key === tab)[2];

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'xmRoadAlerts']}>
      {admin ? (
        <Box sx={{ p: 2 }}>
          <Tabs
            value={tab}
            onChange={(e, value) => select(value)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            {TABS.map(([key, label]) => (
              <Tab key={key} value={key} label={label} />
            ))}
          </Tabs>
          <Content key={tab} />
        </Box>
      ) : (
        <Box sx={{ p: 2 }}>
          <Alert severity="warning">Only the administrator can open Road alerts.</Alert>
        </Box>
      )}
    </PageLayout>
  );
};

export default RoadAlertsPage;
