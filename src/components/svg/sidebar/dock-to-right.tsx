const DockToRight = ({ width = "24px", height = "24px", ...props }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="currentColor"
    {...props}
  >
    <path d="M5.31,20.5q-0.75,0-1.28-0.53T3.5,18.69V5.31q0-0.75 0.53-1.28T5.31,3.5H18.69q0.75,0 1.28,0.53T20.5,5.31V18.69q0,0.75-0.53,1.28T18.69,20.5H5.31ZM8,19V5H5.31Q5.19,5 5.1,5.1T5,5.31V18.69q0,0.12 0.1,0.21T5.31,19H8Zm1.5,0h9.19q0.12,0 0.21-0.1T19,18.69V5.31q0-0.12-0.1-0.21T18.69,5H9.5V19ZM8,19H5.31Q5.19,19 5.1,19T5,19t0.1,0t0.21,0H8Z" />
  </svg>
);

export default DockToRight;
