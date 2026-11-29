import { Autocomplete, TextField, Typography } from '@mui/material';
import { findModel, models, searchModels } from './trackerSetup';

const describe = (m) => {
  if (m.protocol === 'clone') return 'Clone – several protocols';
  if (m.protocol === 'relay') return 'Bluetooth tag – not supported';
  return `Protocol ${m.protocol} • port ${m.port}`;
};

// Searchable tracker model field: every model Traccar supports (brand, model or protocol).
const ModelAutocomplete = ({ value, onChange, label = 'Tracker model' }) => (
  <Autocomplete
    options={models}
    value={findModel(value)}
    onChange={(_, model) => model && onChange(model.name)}
    getOptionLabel={(m) => m.name}
    isOptionEqualToValue={(a, b) => a.name === b.name}
    filterOptions={(_, state) => searchModels(state.inputValue, 150)}
    renderOption={(props, m) => {
      // eslint-disable-next-line no-unused-vars
      const { key, ...rest } = props;
      return (
        <li key={`${m.name}|${m.protocol}`} {...rest}>
          <div>
            <Typography fontWeight={600}>{m.name}</Typography>
            <Typography variant="caption" color="textSecondary">
              {describe(m)}
            </Typography>
          </div>
        </li>
      );
    }}
    renderInput={(params) => (
      <TextField
        {...params}
        label={label}
        placeholder={`Search ${models.length} models: G19S, MV710G, FMB920…`}
        helperText={findModel(value) ? describe(findModel(value)) : 'Type the brand or model'}
      />
    )}
  />
);

export default ModelAutocomplete;
