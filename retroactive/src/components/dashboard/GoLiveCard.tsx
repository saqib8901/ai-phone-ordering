import { useState } from 'react';
import { Rocket, CheckCircle, Circle, Loader2, PartyPopper } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { tenants as tenantsApi } from '@/lib/api';
import confetti from 'canvas-confetti';

interface GoLiveCardProps {
  tenantId: string;
  hasPhone: boolean;
  hasAgent: boolean;
  isLive: boolean;
  loading?: boolean;
  onGoLive: () => void;
}

export function GoLiveCard({
  tenantId,
  hasPhone,
  hasAgent,
  isLive,
  loading,
  onGoLive,
}: GoLiveCardProps) {
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isGoingLive, setIsGoingLive] = useState(false);

  const checklist = [
    { label: 'Phone number assigned', completed: hasPhone },
    { label: 'AI agent configured', completed: hasAgent },
  ];

  const allComplete = checklist.every((item) => item.completed);

  const triggerConfetti = () => {
    const duration = 3000;
    const animationEnd = Date.now() + duration;

    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        clearInterval(interval);
        return;
      }

      const particleCount = 50 * (timeLeft / duration);

      confetti({
        particleCount,
        startVelocity: 30,
        spread: 360,
        origin: {
          x: randomInRange(0.1, 0.9),
          y: Math.random() - 0.2,
        },
        colors: ['#4F6AE8', '#3B53CC', '#22C55E', '#FFD700'],
      });
    }, 250);
  };

  const handleGoLive = async () => {
    setIsGoingLive(true);
    try {
      await tenantsApi.goLive(tenantId);
      setShowConfirmation(false);
      triggerConfetti();
      toast.success('🎉 Congratulations! Your AI receptionist is now live!');
      onGoLive();
    } catch (error: any) {
      toast.error(error.message || 'Failed to go live');
    } finally {
      setIsGoingLive(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="w-5 h-5" />
            Ready to Go Live?
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (isLive) {
    return (
      <Card className="border-success/30 bg-success/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-success">
            <PartyPopper className="w-5 h-5" />
            You're Live!
          </CardTitle>
          <CardDescription>Your AI receptionist is answering calls</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-4 bg-success/10 rounded-lg border border-success/20">
            <div className="w-3 h-3 rounded-full bg-success animate-pulse" />
            <span className="font-medium">AI Receptionist Active</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="w-5 h-5" />
            Ready to Go Live?
          </CardTitle>
          <CardDescription>Complete all steps to activate your AI receptionist</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            {checklist.map((item, index) => (
              <div key={index} className="flex items-center gap-3">
                {item.completed ? (
                  <CheckCircle className="w-5 h-5 text-success flex-shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground/50 flex-shrink-0" />
                )}
                <span
                  className={`text-sm ${
                    item.completed ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <Button
            onClick={() => setShowConfirmation(true)}
            disabled={!allComplete}
            size="lg"
            className="w-full bg-success hover:bg-success/90 text-success-foreground"
          >
            <Rocket className="w-4 h-4 mr-2" />
            Go Live
          </Button>
        </CardContent>
      </Card>

      {/* Confirmation Dialog */}
      <AlertDialog open={showConfirmation} onOpenChange={setShowConfirmation}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you ready to go live?</AlertDialogTitle>
            <AlertDialogDescription>
              Your AI receptionist will start answering real calls. You can't undo this action.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isGoingLive}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleGoLive}
              disabled={isGoingLive}
              className="bg-success hover:bg-success/90"
            >
              {isGoingLive ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Going Live...
                </>
              ) : (
                'Yes, Go Live!'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
