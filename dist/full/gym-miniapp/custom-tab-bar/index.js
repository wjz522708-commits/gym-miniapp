Component({
    data: {
        selected: 0,
        list: [
            { pagePath: '/pages/home/home', text: '首页', icon: 'tab-home' },
            { pagePath: '/pages/exercise/exercise', text: '动作指导', icon: 'tab-move' },
            { pagePath: '/pages/member/member', text: '会员卡', icon: 'tab-card' },
            { pagePath: '/pages/profile/profile', text: '个人中心', icon: 'tab-me' },
        ],
    },

    methods: {
        onTap(event) {
            const index = Number(event.currentTarget.dataset.index);
            const item = this.data.list[index];
            if (!item || index === this.data.selected) return;
            wx.switchTab({ url: item.pagePath });
            this.setData({ selected: index });
        },
    },
});
