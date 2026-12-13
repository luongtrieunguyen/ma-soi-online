import { useEffect, useState } from 'react';
import {
  BookOpen,
  Crown,
  Eye,
  FlaskConical,
  LogOut,
  Moon,
  PlusCircle,
  Radio,
  Scale,
  Trophy,
  UserCircle,
  Users,
} from 'lucide-react';
import {
  calculateDeckBalanceScore,
  type PublicRoomSummary,
  type RoomSettings,
  type UserProfile,
} from '@shared/index';
import { AdminStudioTab } from '../components/admin/AdminStudioTab';
import { RoleDetailModal } from '../components/roles/RoleDetailModal';
import { getPhaseLabel } from '../utils/roleHelpers';
import { CreateRoomTab } from '../components/lobby/CreateRoomTab';
import { ProfileTab } from '../components/lobby/ProfileTab';

export type LobbyTab = 'rooms' | 'create' | 'profile' | 'admin';

interface LobbyPageProps {
  user: UserProfile;
  rooms: PublicRoomSummary[];
  activeTab: LobbyTab;
  onSelectTab: (tab: LobbyTab) => void;
  onJoinRoom: (roomId: string, asSpectator?: boolean) => void;
  onCreateRoom: (settings: RoomSettings, isSandbox?: boolean) => void;
  creatingRoom: boolean;
  lobbyError: string | null;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

export function LobbyPage({
  user,
  rooms,
  activeTab,
  onSelectTab,
  onJoinRoom,
  onCreateRoom,
  creatingRoom,
  lobbyError,
  onUserUpdated,
  onLogout,
}: LobbyPageProps) {
  const [inspectingRoom, setInspectingRoom] = useState<PublicRoomSummary | null>(null);

  useEffect(() => {
    // Cuộn lên đầu khi đổi tab
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Navigation Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/80 px-5 py-4 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-rose-600 shadow-lg shadow-indigo-500/20">
              <Moon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Ma Sói Online</h1>
              <p className="text-xs text-slate-400">
                Xin chào, <span className="font-semibold text-indigo-300">{user.displayName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('rooms')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'rooms'
                  ? 'bg-indigo-500 text-white shadow'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Radio className="h-4 w-4" />
              <span>Danh sách phòng ({rooms.length})</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('create')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'create'
                  ? 'bg-indigo-500 text-white shadow'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              <span>Tạo phòng</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'profile'
                  ? 'bg-indigo-500 text-white shadow'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <UserCircle className="h-4 w-4" />
              <span>Hồ sơ</span>
            </button>

            {user.isAdmin && (
              <button
                type="button"
                onClick={() => onSelectTab('admin')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'admin'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'border border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>Admin Test</span>
              </button>
            )}

            <div className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              <span>{user.rankPoints} pts</span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-200"
              title="Đăng xuất / Đổi tài khoản"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        {lobbyError && activeTab === 'rooms' && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {lobbyError}
          </div>
        )}

        {/* Tab 1: Danh sách phòng đang mở */}
        {activeTab === 'rooms' && (
          <div className="space-y-4">
            {rooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-slate-900/40 px-6 py-16 text-center">
                <Users className="mb-3 h-10 w-10 text-slate-500" />
                <h2 className="text-base font-semibold text-white">Chưa có phòng nào đang mở</h2>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  Hãy chuyển sang tab &quot;Tạo phòng&quot; để mở một bàn Ma Sói mới và mời bạn bè vào chơi!
                </p>
                <button
                  type="button"
                  onClick={() => onSelectTab('create')}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Tạo phòng đầu tiên</span>
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {rooms.map((room) => {
                  const isFull = room.currentPlayers >= room.maxPlayers;
                  const canJoinPhase = room.phase === 'LOBBY' || room.phase === 'GAME_OVER';
                  const isPlaying = !canJoinPhase;
                  const balance = calculateDeckBalanceScore(room.roleCounts);
                  return (
                    <div
                      key={room.roomId}
                      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/75 p-5 transition hover:border-indigo-400/40"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-white">{room.roomName}</h3>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                              <Crown className="h-3.5 w-3.5 text-amber-400" />
                              <span>Quản trò: {room.hostName}</span>
                            </div>
                          </div>
                          <span className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-xs text-slate-300">
                            #{room.roomId}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px]">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-semibold ${
                              room.phase === 'GAME_OVER'
                                ? 'bg-amber-500/20 text-amber-300'
                                : isPlaying
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {getPhaseLabel(room.phase, 1)}
                          </span>
                          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 font-medium text-indigo-300">
                            {room.hostMode === 'MANUAL_MODERATOR'
                              ? 'Quản trò đứng ngoài'
                              : 'Quản trò tự động'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                              balance.isBalanced
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            <Scale className="h-3 w-3" />
                            <span>{balance.label}</span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <div className="flex items-center gap-1.5">
                            <Users className="h-4 w-4 text-indigo-400" />
                            <span>
                              {room.currentPlayers}/{room.maxPlayers}
                            </span>
                          </div>
                          {(room.maxSpectators ?? 5) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                              <Eye className="h-3 w-3" />
                              <span>{room.spectatorCount ?? 0}/{room.maxSpectators ?? 5}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectingRoom(room)}
                            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-indigo-300" />
                            <span>Xem Role</span>
                          </button>

                          {!isPlaying && (
                            <button
                              type="button"
                              disabled={isFull}
                              onClick={() => onJoinRoom(room.roomId, false)}
                              className="rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {isFull ? 'Đầy ghế' : 'Vào phòng'}
                            </button>
                          )}

                          {(room.maxSpectators ?? 5) > 0 && (
                            <button
                              type="button"
                              disabled={(room.spectatorCount ?? 0) >= (room.maxSpectators ?? 5)}
                              onClick={() => onJoinRoom(room.roomId, true)}
                              className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {(room.spectatorCount ?? 0) >= (room.maxSpectators ?? 5)
                                ? 'Đủ khán giả'
                                : 'Vào xem'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Tạo phòng */}
        {activeTab === 'create' && (
          <CreateRoomTab
            onCreateRoom={onCreateRoom}
            creating={creatingRoom}
            error={lobbyError}
          />
        )}

        {/* Tab 3: Profile */}
        {activeTab === 'profile' && (
          <ProfileTab user={user} onUserUpdated={onUserUpdated} />
        )}

        {/* Tab 4: Admin Test (chỉ hiển thị với tài khoản Admin) */}
        {activeTab === 'admin' && user.isAdmin && (
          <AdminStudioTab
            adminUsername={user.id}
            onCreateSandboxRoom={(settings) => onCreateRoom(settings, true)}
            creating={creatingRoom}
            error={lobbyError}
          />
        )}
      </div>

      <RoleDetailModal
        open={Boolean(inspectingRoom)}
        onClose={() => setInspectingRoom(null)}
        title={inspectingRoom ? `Bộ Role: ${inspectingRoom.roomName}` : 'Chi tiết Role'}
        roleCounts={inspectingRoom?.roleCounts}
        roleRules={inspectingRoom?.roleRules}
      />
    </div>
  );
}
