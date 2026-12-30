import React, { useState } from 'react';
import { 
  Zap, 
  MapPin, 
  Search, 
  Bell, 
  HelpCircle, 
  User, 
  Check, 
  Layers, 
  Lock,
  ChevronDown,
  BatteryCharging,
  PlugZap
} from 'lucide-react';
import { CONFIG_THRESHOLDS, UserDomain } from '../../types';

interface HeaderProps {
  activeDomain: UserDomain;
  onChangeDomain: (domain: UserDomain) => void;
  onSearch?: (query: string) => void;
  onOpenNotifications?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeDomain,
  onChangeDomain,
  onSearch,
  onOpenNotifications,
}) => {
  const [searchValue, setSearchValue] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showRegionTip, setShowRegionTip] = useState(false);

  const isCharging = activeDomain === 'charging';
  const platformTitle = isCharging ? '充电主动运维平台' : '储能主动运维平台';
  const roleLabel = isCharging ? '充电运维负责人' : '储能运维负责人';
  const searchPlaceholder = isCharging
    ? '搜索告警 / 场站 / 桩号 / pcare...'
    : '搜索工单号 / 电站 / 风险...';

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchValue(e.target.value);
    onSearch?.(e.target.value);
  };

  const handleSelectDomain = (domain: UserDomain) => {
    if (domain !== activeDomain) {
      onChangeDomain(domain);
    }
    setShowUserMenu(false);
  };

  return (
    <header className="h-14 bg-white border-b border-[#E8E8E8] px-4 lg:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 select-none">
      {/* Left: Brand, Domain Switcher & Region */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className={`w-8 h-8 rounded-md flex items-center justify-center text-white shadow-xs transition-colors ${isCharging ? 'bg-[#096DD9]' : 'bg-[#1890FF]'}`}>
            {isCharging ? (
              <PlugZap className="w-4.5 h-4.5" />
            ) : (
              <Zap className="w-4.5 h-4.5 fill-current" />
            )}
          </div>
          <span className="font-semibold text-base tracking-tight text-[#1F1F1F] whitespace-nowrap">
            {platformTitle}
          </span>
        </div>

        <div className="h-4 w-px bg-[#E8E8E8] shrink-0" />

        {/* Domain Segmented Switcher */}
        <div
          className="inline-flex items-center bg-[#F5F5F5] border border-[#E8E8E8] rounded-md p-0.5 shrink-0"
          role="tablist"
          aria-label="切换负责领域"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isCharging}
            onClick={() => handleSelectDomain('storage')}
            className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              !isCharging
                ? 'bg-white text-[#1890FF] shadow-xs'
                : 'text-[#595959] hover:text-[#1F1F1F]'
            }`}
          >
            <BatteryCharging className="w-3.5 h-3.5" />
            <span>储能领域</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isCharging}
            onClick={() => handleSelectDomain('charging')}
            className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              isCharging
                ? 'bg-white text-[#096DD9] shadow-xs'
                : 'text-[#595959] hover:text-[#1F1F1F]'
            }`}
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>充电领域</span>
          </button>
        </div>

        <div className="h-4 w-px bg-[#E8E8E8] hidden xl:block shrink-0" />

        {/* Region Badge */}
        <div className="relative hidden xl:block shrink-0">
          <div
            onMouseEnter={() => setShowRegionTip(true)}
            onMouseLeave={() => setShowRegionTip(false)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F5F5F5] border border-[#E8E8E8] text-[#595959] text-xs font-medium cursor-not-allowed whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-[#595959]" />
            <span>{CONFIG_THRESHOLDS.CURRENT_REGION}</span>
            <Lock className="w-3 h-3 text-[#8C8C8C] ml-0.5" />
          </div>
          {showRegionTip && (
            <div className="absolute top-full left-0 mt-1 z-50 px-3 py-1.5 rounded bg-[#1F1F1F] text-white text-xs whitespace-nowrap shadow-md animate-in fade-in duration-150">
              华东区域运维中心
            </div>
          )}
        </div>

        {/* Real-time sync status */}
        <div className="hidden 2xl:flex items-center gap-1.5 text-xs text-[#8C8C8C] whitespace-nowrap shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#52C41A]" />
          <span>已同步</span>
        </div>
      </div>

      {/* Right: Search, Actions, Profile */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Search Input */}
        <div className="relative hidden lg:block w-60 xl:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8C8C]" />
          <input
            type="text"
            value={searchValue}
            onChange={handleSearchChange}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded bg-[#F5F5F5] border border-[#E8E8E8] focus:bg-white focus:border-[#1890FF] focus:ring-1 focus:ring-[#1890FF]/20 outline-hidden text-[#262626] transition-all placeholder:text-[#BFBFBF]"
          />
        </div>

        {/* Notifications */}
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative p-2 rounded text-[#595959] hover:bg-[#F5F5F5] hover:text-[#262626] transition-colors cursor-pointer shrink-0"
          title="系统消息通知"
        >
          <Bell className="w-4.5 h-4.5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF4D4F] ring-2 ring-white" />
        </button>

        {/* Help */}
        <button
          type="button"
          className="p-2 rounded text-[#595959] hover:bg-[#F5F5F5] hover:text-[#262626] transition-colors hidden sm:block cursor-pointer shrink-0"
          title="运维知识库与帮助"
        >
          <HelpCircle className="w-4.5 h-4.5" />
        </button>

        <div className="h-5 w-px bg-[#E8E8E8] shrink-0" />

        {/* User profile dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded hover:bg-[#F5F5F5] transition-colors cursor-pointer text-left whitespace-nowrap"
          >
            <div className="w-7 h-7 rounded bg-[#1890FF] text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
              {CONFIG_THRESHOLDS.CURRENT_USER_NAME.charAt(0)}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-sm font-semibold text-[#262626] flex items-center gap-1.5">
                {CONFIG_THRESHOLDS.CURRENT_USER_NAME}
                <span className="text-[11px] px-1.5 py-0.5 bg-blue-50 text-[#1890FF] rounded font-normal">
                  {isCharging ? '充电' : '储能'}
                </span>
              </div>
              <div className="text-[11px] text-[#8C8C8C]">{roleLabel}</div>
            </div>
            <ChevronDown className="w-4 h-4 text-[#8C8C8C] ml-0.5 shrink-0" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-md shadow-lg border border-[#E8E8E8] py-1.5 z-50 text-sm text-[#595959]">
              <div className="px-3.5 py-2.5 border-b border-[#F0F0F0] bg-[#FAFAFA]">
                <p className="font-semibold text-sm text-[#262626]">{CONFIG_THRESHOLDS.CURRENT_USER_NAME}</p>
                <p className="text-xs text-[#8C8C8C]">{roleLabel}</p>
                <p className="text-xs text-[#1890FF] font-mono mt-0.5">ID: OP-JS-80221</p>
              </div>
              <div className="py-1.5 border-b border-[#F0F0F0]">
                <div className="px-3.5 py-1 text-[11px] text-[#8C8C8C] font-medium">切换负责领域</div>
                <button
                  type="button"
                  onClick={() => handleSelectDomain('storage')}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F5F5F5] flex items-center justify-between text-xs text-[#262626] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <BatteryCharging className="w-4 h-4 text-[#1890FF]" />
                    储能领域工作台
                  </span>
                  {!isCharging && <Check className="w-4 h-4 text-[#1890FF]" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectDomain('charging')}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F5F5F5] flex items-center justify-between text-xs text-[#262626] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <PlugZap className="w-4 h-4 text-[#096DD9]" />
                    充电领域工作台
                  </span>
                  {isCharging && <Check className="w-4 h-4 text-[#096DD9]" />}
                </button>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => setShowUserMenu(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F5F5F5] flex items-center gap-2.5 text-[#595959] cursor-pointer text-xs"
                >
                  <User className="w-4 h-4 text-[#8C8C8C]" />
                  <span>个人工作偏好</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowUserMenu(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F5F5F5] flex items-center gap-2.5 text-[#595959] cursor-pointer text-xs"
                >
                  <Layers className="w-4 h-4 text-[#8C8C8C]" />
                  <span>权限范围配置</span>
                </button>
              </div>
              <div className="border-t border-[#F0F0F0] pt-1">
                <button
                  type="button"
                  onClick={() => setShowUserMenu(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-red-50 text-[#FF4D4F] flex items-center gap-2.5 cursor-pointer font-medium text-xs"
                >
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
