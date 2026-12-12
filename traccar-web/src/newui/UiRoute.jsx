import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useUiMode } from './uiMode';

// the new design on computers when chosen; phones always keep the classic (mobile) layout
const UiRoute = ({ classic, modern }) => {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [ui] = useUiMode();
  return desktop && ui === 'new' ? modern : classic;
};

export default UiRoute;
