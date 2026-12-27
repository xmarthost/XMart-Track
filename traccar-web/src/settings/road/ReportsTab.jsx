import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Paper,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import RoadMap from './RoadMap';
import { formatTime, roadFetch, typeColor, typeLabel } from './roadApi';

const ReportsTab = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await roadFetch('/reports');
      setReports(Array.isArray(result) ? result : []);
      setFitKey((k) => k + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // 2+ reports at one spot first
  const sorted = useMemo(
    () =>
      [...reports].sort(
        (a, b) => (b.count || 1) - (a.count || 1) || (b.added || 0) - (a.added || 0),
      ),
    [reports],
  );

  const decide = async (report, action) => {
    setBusy(true);
    setNotice(null);
    try {
      await roadFetch(`/reports/${encodeURIComponent(report.id)}/${action}`, { method: 'POST' });
      setReports((list) => list.filter((r) => r.id !== report.id));
      if (selected?.id === report.id) setSelected(null);
      setNotice({
        severity: 'success',
        text: `Report ${report.id} ${action === 'approve' ? 'approved (now active)' : 'rejected'}`,
      });
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Pending reports: {reports.length}
        </Typography>
        <Button startIcon={<RefreshIcon />} onClick={load} disabled={loading}>
          Reload
        </Button>
        {loading && <CircularProgress size={20} />}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Camera and danger reports from users wait here. Police reports go live at once for 3 hours
        and are not listed. Spots reported by 2 or more people are shown first.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', md: 'row' } }}>
        <TableContainer component={Paper} sx={{ flex: 1, maxHeight: 'calc(100vh - 320px)' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Type</TableCell>
                <TableCell>Reports</TableCell>
                <TableCell>Time</TableCell>
                <TableCell>Note</TableCell>
                <TableCell>Place</TableCell>
                <TableCell align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sorted.map((report) => (
                <TableRow
                  key={report.id}
                  hover
                  selected={selected?.id === report.id}
                  onClick={() => setSelected(report)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell>
                    <Chip
                      size="small"
                      label={typeLabel(report.type)}
                      sx={{ bgcolor: typeColor(report.type), color: '#fff' }}
                    />
                  </TableCell>
                  <TableCell>
                    {report.count > 1 ? <strong>{report.count}</strong> : report.count || 1}
                  </TableCell>
                  <TableCell>{formatTime(report.added)}</TableCell>
                  <TableCell>{report.note || report.message || ''}</TableCell>
                  <TableCell>
                    {Number(report.latitude).toFixed(5)}, {Number(report.longitude).toFixed(5)}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Button
                      size="small"
                      color="success"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        decide(report, 'approve');
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        decide(report, 'reject');
                      }}
                    >
                      Reject
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && !sorted.length && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography variant="body2" color="text.secondary">
                      No pending reports.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RoadMap
            height="calc(100vh - 320px)"
            points={reports}
            selectedId={selected?.id}
            onPointClick={setSelected}
            fitKey={fitKey}
            focus={selected}
          />
        </Box>
      </Box>
    </Stack>
  );
};

export default ReportsTab;
