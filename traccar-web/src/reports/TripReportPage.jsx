import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { IconButton, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import LocationSearchingIcon from '@mui/icons-material/LocationSearching';
import RouteIcon from '@mui/icons-material/Route';
import {
  formatAddress,
  formatDistance,
  formatSpeed,
  formatVolume,
  formatTime,
  formatNumericHours,
} from '../common/util/formatter';
import ReportFilter from './components/ReportFilter';
import { useAttributePreference, usePreference } from '../common/util/preferences';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SelectField from '../common/components/SelectField';
import ReportsMenu from './components/ReportsMenu';
import ColumnSelect from './components/ColumnSelect';
import ResizeHandle from './components/ResizeHandle';
import usePersistedState from '../common/util/usePersistedState';
import { useCatch, useCatchCallback, useAsyncTask } from '../reactHelper';
import useReportStyles from './common/useReportStyles';
import MapView from '../map/core/MapView';
import MapRoutePath from '../map/MapRoutePath';
import ReportAddress, { googleMapsLink } from './components/ReportAddress';
import { cachedAddress, resolveAddress } from '../common/components/AddressValue';
import prettyExport from './common/prettyExport';
import TableShimmer from '../common/components/TableShimmer';
import MapMarkers from '../map/MapMarkers';
import MapCamera from '../map/MapCamera';
import MapGeofence from '../map/MapGeofence';
import scheduleReport from './common/scheduleReport';
import MapScale from '../map/MapScale';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { deviceEquality } from '../common/util/deviceEquality';

const columnsArray = [
  ['startTime', 'reportStartTime'],
  ['startOdometer', 'reportStartOdometer'],
  ['startAddress', 'reportStartAddress'],
  ['endTime', 'reportEndTime'],
  ['endOdometer', 'reportEndOdometer'],
  ['endAddress', 'reportEndAddress'],
  ['distance', 'sharedDistance'],
  ['averageSpeed', 'reportAverageSpeed'],
  ['maxSpeed', 'reportMaximumSpeed'],
  ['duration', 'reportDuration'],
  ['spentFuel', 'reportSpentFuel'],
  ['driverName', 'sharedDriver'],
  ['business', 'sharedType'],
];
const columnsMap = new Map(columnsArray);

const TripReportPage = () => {
  const navigate = useNavigate();
  const { classes } = useReportStyles();
  const t = useTranslation();

  const devices = useSelector((state) => state.devices.items, deviceEquality(['id', 'name']));

  const distanceUnit = useAttributePreference('distanceUnit');
  const speedUnit = useAttributePreference('speedUnit');
  const volumeUnit = useAttributePreference('volumeUnit');
  const coordinateFormat = usePreference('coordinateFormat');

  const [columns, setColumns] = usePersistedState('tripColumns', [
    'startTime',
    'endTime',
    'distance',
    'averageSpeed',
  ]);
  const [tripType, setTripType] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [route, setRoute] = useState(null);

  const filteredItems = items.filter(
    (item) => !tripType || item.business === (tripType === 'business'),
  );

  const markers = selectedItem && [
    {
      latitude: selectedItem.startLat,
      longitude: selectedItem.startLon,
      image: 'start-success',
    },
    {
      latitude: selectedItem.endLat,
      longitude: selectedItem.endLon,
      image: 'finish-error',
    },
  ];

  useAsyncTask(
    async ({ signal }) => {
      if (selectedItem) {
        const query = new URLSearchParams({
          deviceId: selectedItem.deviceId,
          from: selectedItem.startTime,
          to: selectedItem.endTime,
        });
        const response = await fetchOrThrow(`api/reports/route?${query.toString()}`, {
          headers: { Accept: 'application/json' },
          signal,
        });
        setRoute(await response.json());
      } else {
        setRoute(null);
      }
    },
    [selectedItem],
  );

  const onShow = useCatchCallback(async ({ deviceIds, groupIds, from, to }) => {
    const query = new URLSearchParams({ from, to });
    deviceIds.forEach((deviceId) => query.append('deviceId', deviceId));
    groupIds.forEach((groupId) => query.append('groupId', groupId));
    setLoading(true);
    try {
      const response = await fetchOrThrow(`api/reports/trips?${query.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      setItems(await response.json());
    } finally {
      setLoading(false);
    }
  }, []);

  // XMart: Excel / PDF file with the addresses (looked up now when the table did not have them
  // yet; after 25 seconds the rest are written as coordinates), Google Maps links and totals
  const onExport = useCatch(async (options) => {
    const deadline = Date.now() + 25000;
    const place = async (address, latitude, longitude) => {
      let text = address || cachedAddress(latitude, longitude);
      if (!text && latitude != null && Date.now() < deadline) {
        text = await Promise.race([
          resolveAddress(latitude, longitude),
          new Promise((resolve) =>
            setTimeout(() => resolve(null), Math.max(0, deadline - Date.now())),
          ),
        ]);
      }
      return {
        text: text || formatAddress({ latitude, longitude }, coordinateFormat),
        link: latitude != null ? googleMapsLink(latitude, longitude) : null,
      };
    };
    const kindOf = (key) => {
      if (key === 'startAddress' || key === 'endAddress') return 'address';
      if (key === 'startTime' || key === 'endTime') return 'time';
      if (
        [
          'startOdometer',
          'endOdometer',
          'distance',
          'averageSpeed',
          'maxSpeed',
          'duration',
          'spentFuel',
        ].includes(key)
      )
        return 'number';
      return 'text';
    };
    const byDevice = new Map();
    filteredItems.forEach((item) => {
      if (!byDevice.has(item.deviceId)) byDevice.set(item.deviceId, []);
      byDevice.get(item.deviceId).push(item);
    });
    const sections = [];
    for (const [deviceId, trips] of byDevice) {
      const rows = [];
      for (const item of trips) {
        const cells = [];
        for (const key of columns) {
          if (key === 'startAddress') {
            cells.push(await place(item.startAddress, item.startLat, item.startLon));
          } else if (key === 'endAddress') {
            cells.push(await place(item.endAddress, item.endLat, item.endLon));
          } else {
            const value = formatValue(item, key);
            cells.push(value == null ? '' : String(value));
          }
        }
        rows.push(cells);
      }
      const distance = trips.reduce((sum, it) => sum + (it.distance || 0), 0);
      const duration = trips.reduce((sum, it) => sum + (it.duration || 0), 0);
      const maxSpeed = trips.reduce((max, it) => Math.max(max, it.maxSpeed || 0), 0);
      const average = duration > 0 ? distance / 1852 / (duration / 3600000) : 0;
      const total = columns.map((key, index) => {
        if (index === 0) return `Total (${trips.length} trips)`;
        if (key === 'distance') return formatDistance(distance, distanceUnit, t);
        if (key === 'duration') return formatNumericHours(duration, t);
        if (key === 'maxSpeed') return maxSpeed > 0 ? formatSpeed(maxSpeed, speedUnit, t) : '';
        return '';
      });
      sections.push({
        name: devices[deviceId]?.name || String(deviceId),
        summary: [
          ['Trips', String(trips.length)],
          ['Distance', formatDistance(distance, distanceUnit, t)],
          ['Driving time', formatNumericHours(duration, t)],
          ['Average speed', average > 0 ? formatSpeed(average, speedUnit, t) : '-'],
          ['Top speed', maxSpeed > 0 ? formatSpeed(maxSpeed, speedUnit, t) : '-'],
        ],
        columns: columns.map((key) => ({ header: t(columnsMap.get(key)), kind: kindOf(key) })),
        rows,
        total,
      });
    }
    await prettyExport(
      {
        title: t('reportTrips'),
        fileName: `trips-${new Date().toISOString().slice(0, 10)}`,
        period: `${formatTime(options.from, 'minutes')} – ${formatTime(options.to, 'minutes')}`,
        generated: formatTime(new Date(), 'minutes'),
        sections,
      },
      options.format,
    );
  });

  const onSchedule = useCatch(async (deviceIds, groupIds, report) => {
    report.type = 'trips';
    await scheduleReport(deviceIds, groupIds, report);
    navigate('/reports/scheduled');
  });

  const navigateToReplay = (item) => {
    navigate({
      pathname: '/replay',
      search: new URLSearchParams({
        from: item.startTime,
        to: item.endTime,
        deviceId: item.deviceId,
      }).toString(),
    });
  };

  const formatValue = (item, key) => {
    const value = item[key];
    switch (key) {
      case 'deviceId':
        return devices[value].name;
      case 'business':
        return t(value ? 'positionBusiness' : 'reportPrivate');
      case 'startTime':
      case 'endTime':
        return formatTime(value, 'minutes');
      case 'startOdometer':
      case 'endOdometer':
      case 'distance':
        return formatDistance(value, distanceUnit, t);
      case 'averageSpeed':
      case 'maxSpeed':
        return value > 0 ? formatSpeed(value, speedUnit, t) : null;
      case 'duration':
        return formatNumericHours(value, t);
      case 'spentFuel':
        return value > 0 ? formatVolume(value, volumeUnit, t) : null;
      case 'startAddress':
        return <ReportAddress latitude={item.startLat} longitude={item.startLon} address={value} />;
      case 'endAddress':
        return <ReportAddress latitude={item.endLat} longitude={item.endLon} address={value} />;
      default:
        return value;
    }
  };

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'reportTrips']}>
      <div className={classes.container}>
        {selectedItem && (
          <>
            <div className={classes.containerMap}>
              <MapView>
                <MapGeofence />
                {route && (
                  <>
                    <MapRoutePath positions={route} />
                    <MapMarkers markers={markers} />
                    <MapCamera positions={route} />
                  </>
                )}
              </MapView>
              <MapScale />
            </div>
            <ResizeHandle />
          </>
        )}
        <div className={classes.containerMain}>
          <div className={classes.header}>
            <ReportFilter
              onShow={onShow}
              onExport={onExport}
              onSchedule={onSchedule}
              deviceType="multiple"
              loading={loading}
              formats={['xlsx', 'pdf']}
            >
              <div className={classes.filterItem}>
                <SelectField
                  fullWidth
                  label={t('sharedType')}
                  value={tripType}
                  data={[
                    { id: 'business', name: t('positionBusiness') },
                    { id: 'private', name: t('reportPrivate') },
                  ]}
                  onChange={(event) => {
                    setTripType(event.target.value);
                    setSelectedItem(null);
                  }}
                />
              </div>
              <ColumnSelect columns={columns} setColumns={setColumns} columnsArray={columnsArray} />
            </ReportFilter>
          </div>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell className={classes.columnAction} />
                <TableCell>{t('sharedDevice')}</TableCell>
                {columns.map((key) => (
                  <TableCell key={key}>{t(columnsMap.get(key))}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading ? (
                filteredItems.map((item) => (
                  <TableRow key={item.startPositionId}>
                    <TableCell className={classes.columnAction} padding="none">
                      <div className={classes.columnActionContainer}>
                        {selectedItem === item ? (
                          <IconButton size="small" onClick={() => setSelectedItem(null)}>
                            <GpsFixedIcon fontSize="small" />
                          </IconButton>
                        ) : (
                          <IconButton size="small" onClick={() => setSelectedItem(item)}>
                            <LocationSearchingIcon fontSize="small" />
                          </IconButton>
                        )}
                        <IconButton size="small" onClick={() => navigateToReplay(item)}>
                          <RouteIcon fontSize="small" />
                        </IconButton>
                      </div>
                    </TableCell>
                    <TableCell>{devices[item.deviceId].name}</TableCell>
                    {columns.map((key) => (
                      <TableCell key={key}>{formatValue(item, key)}</TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableShimmer columns={columns.length + 2} startAction />
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </PageLayout>
  );
};

export default TripReportPage;
