import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Globe, Key, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const TIMEZONES = [
  { value: "UTC",                  label: "UTC (Coordinated Universal Time)" },
  { value: "America/New_York",     label: "Eastern Time (New York)" },
  { value: "America/Chicago",      label: "Central Time (Chicago)" },
  { value: "America/Denver",       label: "Mountain Time (Denver)" },
  { value: "America/Los_Angeles",  label: "Pacific Time (Los Angeles)" },
  { value: "America/Toronto",      label: "Eastern Time (Toronto)" },
  { value: "America/Vancouver",    label: "Pacific Time (Vancouver)" },
  { value: "America/Sao_Paulo",    label: "Brasilia Time (São Paulo)" },
  { value: "Europe/London",        label: "GMT/BST (London)" },
  { value: "Europe/Paris",         label: "Central European Time (Paris)" },
  { value: "Europe/Berlin",        label: "Central European Time (Berlin)" },
  { value: "Europe/Moscow",        label: "Moscow Time" },
  { value: "Africa/Freetown",      label: "GMT (Freetown, Sierra Leone)" },
  { value: "Africa/Lagos",         label: "West Africa Time (Lagos)" },
  { value: "Africa/Johannesburg",  label: "South Africa Time (Johannesburg)" },
  { value: "Asia/Dubai",           label: "Gulf Standard Time (Dubai)" },
  { value: "Asia/Kolkata",         label: "India Standard Time (Mumbai)" },
  { value: "Asia/Singapore",       label: "Singapore Time" },
  { value: "Asia/Tokyo",           label: "Japan Standard Time (Tokyo)" },
  { value: "Asia/Shanghai",        label: "China Standard Time (Shanghai)" },
  { value: "Australia/Sydney",     label: "Australian Eastern Time (Sydney)" },
];

export default function Settings() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);

  // Timezone
  const { data: tzData } = trpc.userPrefs.getTimezone.useQuery();
  const [selectedTz, setSelectedTz] = useState<string>("");
  const setTimezoneMutation = trpc.userPrefs.setTimezone.useMutation({
    onSuccess: () => toast.success("Timezone saved"),
    onError: (err) => toast.error(err.message || "Failed to save timezone"),
  });
  // Sync once loaded
  const displayTz = selectedTz || tzData?.timezone || "UTC";

  const changePasswordMutation = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Password changed successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to change password");
    },
  });

  const { data: apiKeyStatus, refetch: refetchApiKey } = trpc.ai.getApiKeyStatus.useQuery();

  const saveApiKeyMutation = trpc.ai.saveApiKey.useMutation({
    onSuccess: () => {
      toast.success(apiKeyInput.trim() ? "API key saved" : "API key removed");
      setApiKeyInput("");
      setShowApiKeyInput(false);
      refetchApiKey();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save API key");
    },
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }
    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  const handleSaveApiKey = () => {
    saveApiKeyMutation.mutate({ apiKey: apiKeyInput });
  };

  const handleRemoveApiKey = () => {
    saveApiKeyMutation.mutate({ apiKey: "" });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage your account preferences</p>
      </div>

      {/* Change Password */}
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="text-base">Change Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current">Current Password</Label>
              <Input
                id="current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new">New Password</Label>
              <Input
                id="new"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Confirm New Password</Label>
              <Input
                id="confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <Button
              type="submit"
              disabled={changePasswordMutation.isPending}
              style={{ backgroundColor: "#1F3864" }}
            >
              {changePasswordMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* OpenAI API Key */}
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Personal OpenAI API Key
          </CardTitle>
          <CardDescription>
            Optionally provide your own OpenAI API key for AI Insights and AI Reports.
            If not set, the system default key will be used.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {apiKeyStatus?.hasKey ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 rounded-md bg-green-50 border border-green-200">
                <Key className="h-4 w-4 text-green-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-green-800">Personal key active</p>
                  <p className="text-xs text-green-600 font-mono">{apiKeyStatus.masked}</p>
                </div>
              </div>
              {!showApiKeyInput ? (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowApiKeyInput(true)}
                  >
                    Replace Key
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700"
                    onClick={handleRemoveApiKey}
                    disabled={saveApiKeyMutation.isPending}
                  >
                    {saveApiKeyMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Remove Key"
                    )}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="apikey">New API Key</Label>
                  <Input
                    id="apikey"
                    type="password"
                    placeholder="sk-..."
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={handleSaveApiKey}
                      disabled={saveApiKeyMutation.isPending || !apiKeyInput.trim()}
                      style={{ backgroundColor: "#1F3864" }}
                    >
                      {saveApiKeyMutation.isPending && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                      )}
                      Save
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setShowApiKeyInput(false); setApiKeyInput(""); }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 rounded-md bg-gray-50 border border-gray-200">
                <Key className="h-4 w-4 text-gray-400 shrink-0" />
                <p className="text-sm text-muted-foreground">Using system default key</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="apikey">Your OpenAI API Key (optional)</Label>
                <Input
                  id="apikey"
                  type="password"
                  placeholder="sk-..."
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Get your key at{" "}
                  <a
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    platform.openai.com/api-keys
                  </a>
                </p>
                <Button
                  size="sm"
                  onClick={handleSaveApiKey}
                  disabled={saveApiKeyMutation.isPending || !apiKeyInput.trim()}
                  style={{ backgroundColor: "#1F3864" }}
                >
                  {saveApiKeyMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  )}
                  Save Key
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      {/* Timezone */}
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-4 w-4" />
            Timezone
          </CardTitle>
          <CardDescription>
            Used when importing .ics and .msg meeting files to display times in your local timezone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Your Timezone</Label>
            <Select value={displayTz} onValueChange={setSelectedTz}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            style={{ backgroundColor: "#1F3864" }}
            onClick={() => setTimezoneMutation.mutate({ timezone: displayTz })}
            disabled={setTimezoneMutation.isPending}
          >
            {setTimezoneMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
            Save Timezone
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
