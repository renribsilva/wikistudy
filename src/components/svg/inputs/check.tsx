const Check = ({ width = "24px", height = "24px", ...props }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="currentColor"
    {...props}
  >
    <path d="M9.55,15.52l8.64-8.64q0.22-0.22 0.52-0.23t0.53,0.23t0.23,0.53T19.24,7.95l-9.06,9.07q-0.27,0.27-0.63,0.27T8.92,17.02L4.74,12.85q-0.22-0.22-0.22-0.53t0.24-0.54t0.53-0.23t0.53,0.23l3.72,3.74Z" />
  </svg>
);

export default Check;
