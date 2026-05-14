import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Login from "./pages/Login";
import AppLayout from "./components/AppLayout";
import AnalystHistory from "./pages/AnalystHistory";
import ManagerDashboard from "./pages/ManagerDashboard";
import Settings from "./pages/Settings";
import Projects from "./pages/Projects";
import ProjectDetail from "./pages/ProjectDetail";
import MyTasks from "./pages/MyTasks";
import Schedule from "./pages/Schedule";
import RoutineTasks from "./pages/RoutineTasks";
import VarianceReport from "./pages/VarianceReport";
import Workload from "./pages/Workload";
import ActivityLog from "./pages/ActivityLog";
import WeeklyDigest from "./pages/WeeklyDigest";
import Goals from "./pages/Goals";
import Templates from "./pages/Templates";
import Notifications from "./pages/Notifications";
import Today from "./pages/Today";
import Search from "./pages/Search";
import WeeklyReflection from "./pages/WeeklyReflection";
import FocusTimer from "./pages/FocusTimer";
import Approvals from "./pages/Approvals";
import MySubmissions from "./pages/MySubmissions";
import MyWorkloadPage from "./pages/MyWorkloadPage";
import DeliverableDetail from "./pages/DeliverableDetail";

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/">
        <Redirect to="/today" />
      </Route>
      <Route path="/history">
        <AppLayout>
          <AnalystHistory />
        </AppLayout>
      </Route>
      <Route path="/dashboard">
        <AppLayout requireAdmin>
          <ManagerDashboard />
        </AppLayout>
      </Route>
      <Route path="/settings">
        <AppLayout>
          <Settings />
        </AppLayout>
      </Route>
      <Route path="/projects">
        <AppLayout>
          <Projects />
        </AppLayout>
      </Route>
      <Route path="/projects/:id">
        <AppLayout>
          <ProjectDetail />
        </AppLayout>
      </Route>
      <Route path="/my-tasks">
        <AppLayout>
          <MyTasks />
        </AppLayout>
      </Route>
      <Route path="/schedule">
        <AppLayout>
          <Schedule />
        </AppLayout>
      </Route>
      <Route path="/routine-tasks">
        <AppLayout>
          <RoutineTasks />
        </AppLayout>
      </Route>
      <Route path="/variance-report">
        <AppLayout requireAdmin>
          <VarianceReport />
        </AppLayout>
      </Route>
      <Route path="/workload">
        <AppLayout>
          <Workload />
        </AppLayout>
      </Route>
      <Route path="/activity-log">
        <AppLayout requireAdmin>
          <ActivityLog />
        </AppLayout>
      </Route>
      <Route path="/weekly-digest">
        <AppLayout requireAdmin>
          <WeeklyDigest />
        </AppLayout>
      </Route>
      <Route path="/goals">
        <AppLayout>
          <Goals />
        </AppLayout>
      </Route>
      <Route path="/templates">
        <AppLayout>
          <Templates />
        </AppLayout>
      </Route>
      <Route path="/notifications">
        <AppLayout>
          <Notifications />
        </AppLayout>
      </Route>
      <Route path="/today">
        <AppLayout>
          <Today />
        </AppLayout>
      </Route>
      <Route path="/search">
        <AppLayout>
          <Search />
        </AppLayout>
      </Route>
      <Route path="/reflection">
        <AppLayout>
          <WeeklyReflection />
        </AppLayout>
      </Route>
      <Route path="/focus">
        <AppLayout>
          <FocusTimer />
        </AppLayout>
      </Route>
      <Route path="/approvals">
        <Approvals />
      </Route>
      <Route path="/my-submissions">
        <MySubmissions />
      </Route>
      <Route path="/deliverables/:id" component={DeliverableDetail} />
      <Route path="/my-workload">
        <MyWorkloadPage />
      </Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
