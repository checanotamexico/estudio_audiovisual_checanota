import AdminPanel from "./Panel";

export default function Home() {
  return <AdminPanel initialDate={process.env.F4_REVIEW_DATE} />;
}
