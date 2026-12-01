import { useCallback, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table,
  TableRow,
  TableCell,
  TableHead,
  TableBody,
  Switch,
  TableFooter,
  FormControlLabel,
  Chip,
  Fab,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CustomerDialog from '../common/components/xmart/CustomerDialog';
import LoginIcon from '@mui/icons-material/Login';
import LinkIcon from '@mui/icons-material/Link';
import { useCatch, useAsyncTask, useScrollToLoad, pageSize } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import CollectionActions from './components/CollectionActions';
import TableShimmer from '../common/components/TableShimmer';
import { useManager } from '../common/util/permissions';
import SearchHeader from './components/SearchHeader';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import UserDevicesValue from './components/UserDevicesValue';

const UsersPage = () => {
  const { classes } = useSettingsStyles();
  const navigate = useNavigate();
  const t = useTranslation();

  const manager = useManager();

  const [reloadKey, reload] = useReducer((k) => k + 1, 0);
  const [items, setItems] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const [temporary, setTemporary] = useState(false);
  // XMart: the same customer form as the dealer portal (new and edit); Traccar's full user form
  // stays for the administrator under "Advanced settings"
  const [dialog, setDialog] = useState(null); // null | { id } | { id: null } for a new account

  const actionEdit = {
    key: 'edit',
    title: t('sharedEdit'),
    icon: <EditIcon fontSize="small" />,
    handler: (userId) => setDialog({ id: userId }),
  };

  const handleLogin = useCatch(async (userId) => {
    await fetchOrThrow(`api/session/${userId}`);
    window.location.replace(document.baseURI);
  });

  const actionLogin = {
    key: 'login',
    title: t('loginLogin'),
    icon: <LoginIcon fontSize="small" />,
    handler: handleLogin,
  };

  const actionConnections = {
    key: 'connections',
    title: t('sharedConnections'),
    icon: <LinkIcon fontSize="small" />,
    handler: (userId) => navigate(`/settings/user/${userId}/connections`),
  };

  const loadItems = useCallback(
    async (offset, signal) => {
      const query = new URLSearchParams({ excludeAttributes: true, limit: pageSize, offset });
      if (searchKeyword) {
        query.append('keyword', searchKeyword);
      }
      const response = await fetchOrThrow(`api/users?${query.toString()}`, { signal });
      const data = await response.json();
      setItems((previous) => (offset ? [...previous, ...data] : data));
      setHasMore(data.length >= pageSize);
    },
    [searchKeyword],
  );

  const sentinelRef = useScrollToLoad(() => loadItems(items.length));

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      setItems([]);
      await loadItems(0, signal);
    },
    [reloadKey, loadItems],
  );

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'settingsUsers']}>
      <SearchHeader keyword={searchKeyword} setKeyword={setSearchKeyword} />
      <Table className={classes.table}>
        <TableHead>
          <TableRow>
            <TableCell>{t('sharedName')}</TableCell>
            <TableCell>Login</TableCell>
            <TableCell>Phone</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>{t('deviceTitle')}</TableCell>
            <TableCell className={classes.columnAction} />
          </TableRow>
        </TableHead>
        <TableBody>
          {items
            .filter((u) => temporary || !u.temporary)
            .map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.email}</TableCell>
                <TableCell>{item.phone || ''}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    variant="outlined"
                    label={
                      item.administrator
                        ? 'Admin'
                        : (item.userLimit || 0) !== 0
                          ? 'Dealer'
                          : item.readonly
                            ? 'Viewer'
                            : 'Customer'
                    }
                    color={
                      item.administrator
                        ? 'error'
                        : (item.userLimit || 0) !== 0
                          ? 'warning'
                          : 'primary'
                    }
                  />
                </TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={item.disabled ? 'Disabled' : 'Enabled'}
                    color={item.disabled ? 'default' : 'success'}
                  />
                </TableCell>
                <TableCell>
                  <UserDevicesValue userId={item.id} />
                </TableCell>
                <TableCell className={classes.columnAction} padding="none">
                  <CollectionActions
                    itemId={item.id}
                    endpoint="users"
                    onReload={reload}
                    customActions={
                      manager
                        ? [actionEdit, actionLogin, actionConnections]
                        : [actionEdit, actionConnections]
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          {hasMore && (
            <TableShimmer ref={items.length > 0 ? sentinelRef : null} columns={7} endAction />
          )}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={7} align="right">
              <FormControlLabel
                control={
                  <Switch
                    value={temporary}
                    onChange={(e) => setTemporary(e.target.checked)}
                    size="small"
                  />
                }
                label={t('userTemporary')}
                labelPlacement="start"
              />
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
      <Fab
        color="primary"
        onClick={() => setDialog({ id: null })}
        sx={{ position: 'fixed', right: 24, bottom: 24 }}
        aria-label="Add customer"
      >
        <AddIcon />
      </Fab>
      <CustomerDialog
        open={Boolean(dialog)}
        accountId={dialog?.id || null}
        onClose={() => setDialog(null)}
        onSaved={() => reload()}
      />
    </PageLayout>
  );
};

export default UsersPage;
