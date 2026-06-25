import { CheckCircle, Circle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface SetupProgressCardProps {
  hasPhone: boolean;
  hasAgent: boolean;
  isLive: boolean;
  loading?: boolean;
}

export function SetupProgressCard({
  hasPhone,
  hasAgent,
  isLive,
  loading,
}: SetupProgressCardProps) {
  const steps = [
    { label: 'Request phone number', completed: hasPhone },
    { label: 'Select AI agent', completed: hasAgent },
    { label: 'Go live', completed: isLive },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const progress = (completedCount / steps.length) * 100;

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">Setup Progress</CardTitle>
          <CardDescription>Complete these steps to go live</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">Setup Progress</CardTitle>
        <CardDescription>Complete these steps to go live</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">{completedCount}/{steps.length} completed</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="space-y-3 pt-2">
          {steps.map((step, index) => (
            <div key={index} className="flex items-center gap-3">
              {step.completed ? (
                <CheckCircle className="w-5 h-5 text-success flex-shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-muted-foreground/50 flex-shrink-0" />
              )}
              <span
                className={`text-sm ${
                  step.completed ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
