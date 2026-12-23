const Notification = ({ width = "24px", height = "24px", ...props }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="currentColor"
    {...props}
  >
    <path d="M5.25,18.88q-0.32,0-0.53-0.22T4.5,18.13T4.72,17.6t0.53-0.22H6.31V9.92q0-2.02 1.25-3.57t3.2-1.98V3.75q0-0.52 0.36-0.89T12,2.5t0.89,0.36t0.37,0.89V4.37q1.95,0.43 3.2,1.98t1.25,3.57v7.46h1.06q0.32,0 0.53,0.22t0.22,0.53t-0.22,0.53t-0.53,0.22H5.25ZM12,11.56Zm0,10.13q-0.75,0-1.28-0.53t-0.53-1.28h3.62q0,0.75-0.53,1.28T12,21.69ZM7.81,17.38h8.38V9.92q0-1.74-1.23-2.96T12,5.73T9.04,6.96T7.81,9.92v7.46Z" />
  </svg>
);

export default Notification;
