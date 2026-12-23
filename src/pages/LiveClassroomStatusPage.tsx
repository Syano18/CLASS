import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';

export const LiveClassroomStatusPage: React.FC = () => {
  const { currentUser, liveRooms, endRoomSession } = useClassContext();
  const [pendingEndRoom, setPendingEndRoom] = useState<{ classroom: string; faculty?: string } | null>(null);
  const canForceEnd = currentUser.role === 'Administrator' || currentUser.role === 'Department Staff';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-end">
        <StatusBadge label="LIVE FEED" variant="green" className="py-1 px-3 rounded-full" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {liveRooms.map((room) => {
          const borderClass =
            room.status === 'ACTIVE'
              ? 'border-emerald-300/90'
              : room.status === 'SCHEDULED'
              ? 'border-amber-300/90'
              : 'border-slate-200/90';

          return (
            <div
              key={room.classroom}
              className={`bg-white rounded-xl border ${borderClass} p-5 shadow-xs flex flex-col justify-between min-h-[240px]`}
            >
              <div>
                {/* Header */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="font-mono text-base font-bold text-slate-900">{room.classroom}</h3>
                  {room.status === 'ACTIVE' && <StatusBadge label="ACTIVE" variant="green" />}
                  {room.status === 'AVAILABLE' && <StatusBadge label="AVAILABLE" variant="slate" />}
                  {room.status === 'SCHEDULED' && <StatusBadge label="SCHEDULED" variant="amber" />}
                </div>

                {/* Body */}
                {room.status === 'AVAILABLE' ? (
                  <p className="text-sm italic text-slate-400 mt-2">No active classroom session.</p>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        {room.status === 'SCHEDULED' ? 'Scheduled Faculty' : 'Faculty'}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">{room.faculty}</div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        Subject
                      </div>
                      <div className="text-sm text-slate-700 mt-0.5">{room.subject}</div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        Section
                      </div>
                      <div className="text-xs font-mono font-medium text-slate-700 mt-0.5">
                        {room.section}
                      </div>
                    </div>

                    {room.status === 'ACTIVE' && room.startTime && (
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                          Session Started
                        </div>
                        <div className="text-xs font-mono font-bold text-slate-900 mt-0.5">
                          {room.startTime}
                        </div>
                      </div>
                    )}

                    {room.status === 'SCHEDULED' && (
                      <p className="text-xs italic text-slate-400 pt-1">
                        Awaiting RFID authentication to start session.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-400">{room.iotDeviceId}</span>
                  <StatusBadge
                    label={room.connection}
                    variant={room.connection === 'CONNECTED' ? 'green' : 'red'}
                  />
                </div>
                {canForceEnd && room.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingEndRoom({ classroom: room.classroom, faculty: room.faculty })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    End Session
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingEndRoom)}
        title="End Active Classroom Session"
        message={
          pendingEndRoom
            ? `Force-end the active session in ${pendingEndRoom.classroom}${
                pendingEndRoom.faculty ? ` (${pendingEndRoom.faculty})` : ''
              } and mark the classroom as Available?`
            : ''
        }
        confirmLabel="Yes, End Session"
        variant="danger"
        onConfirm={async () => {
          if (!pendingEndRoom) return;
          const roomName = pendingEndRoom.classroom;
          setPendingEndRoom(null);
          await endRoomSession(roomName);
        }}
        onCancel={() => setPendingEndRoom(null)}
      />
    </div>
  );
};
