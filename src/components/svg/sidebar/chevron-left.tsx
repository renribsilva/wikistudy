const ChevronLeft = ({ width = "24px", height = "24px", ...props }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="currentColor"
    {...props}
  >
    <path d="M14,17.65L8.35,12L14,6.35L15.05,7.4L10.45,12l4.6,4.6L14,17.65Z" />
  </svg>
);

export default ChevronLeft;
