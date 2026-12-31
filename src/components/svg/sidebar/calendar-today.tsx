const CalendarToday = ({ width = "24px", height = "24px", ...props }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="currentColor"
    {...props}
  >
    <path d="M5.31,21.5q-0.76,0-1.28-0.52T3.5,19.69V6.31q0-0.76 0.52-1.28T5.31,4.5H6.69V3.15q0-0.33 0.22-0.55T7.46,2.38T8.01,2.6T8.23,3.15V4.5h7.58V3.13q0-0.32 0.22-0.53t0.53-0.22T17.09,2.6t0.22,0.53V4.5h1.38q0.76,0 1.28,0.52T20.5,6.31V19.69q0,0.76-0.52,1.28T18.69,21.5H5.31Zm0-1.5H18.69q0.12,0 0.21-0.1T19,19.69V10.31H5v9.38q0,0.12 0.1,0.21T5.31,20ZM5,8.81H19V6.31q0-0.12-0.1-0.21T18.69,6H5.31Q5.19,6 5.1,6.1T5,6.31v2.5Zm0,0V6.31Q5,6.19 5,6.1T5,6T5,6.1T5,6.31v2.5Z" />
  </svg>
);

export default CalendarToday;
