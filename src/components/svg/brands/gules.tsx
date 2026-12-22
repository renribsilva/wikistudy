const Gules = ({
  width = "24px",
  height = "24px",
  color = "#b32e3b",
  ...props
}) => (
  <svg
    width={width}
    height={height}
    viewBox="0 0 512 512"
    fill="none"
    stroke="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    style={{ color }}
    {...props}
  >
    <rect
      strokeWidth="30"
      width="318.19806"
      height="318.19806"
      x="202.93965"
      y="-159.09903"
      transform="rotate(45)"
      ry="28.123493"
    />
    <circle strokeWidth="30" cx="316.12448" cy="220.58041" r="45" />
    <circle strokeWidth="30" cx="316.12448" cy="220.58041" r="5" />
    <rect
      fill="currentColor"
      strokeWidth="24.5125"
      width="174.01607"
      height="5.4874873"
      x="227.89882"
      y="327.56726"
      ry="2.7437437"
    />
    <rect
      fill="currentColor"
      strokeWidth="22.4031"
      width="104.99586"
      height="7.5968461"
      x="155.69377"
      y="-137.95897"
      ry="3.7984231"
      transform="rotate(90)"
    />
    <rect
      fill="currentColor"
      strokeWidth="22.7835"
      width="114.31498"
      height="7.2164831"
      x="112.12746"
      y="-182.57704"
      ry="3.6082416"
      transform="rotate(90)"
    />
  </svg>
);

export default Gules;
