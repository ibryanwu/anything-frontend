import { Typography, Link } from '@mui/material';

export default function Forbidden() {
  return (
    <div>
      <Typography variant='h1' color='error' fontWeight='bold'>
        Access forbidden
      </Typography>
      <Link variant='h4' color='inherit' href='/login'>
        Return to login page
      </Link>
      .
    </div>
  );
}
