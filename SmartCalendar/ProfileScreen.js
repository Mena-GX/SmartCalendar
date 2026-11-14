import { StyleSheet, Text, View, Pressable, Image, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Entypo from '@expo/vector-icons/Entypo';
import * as ImagePicker from 'expo-image-picker';
import { useState  } from 'react';

import { useAuth } from './AuthContext';
import { useFriends } from './FriendsContext';

export default function ProfileScreen({navigation}){
    const { user, signOut, deleteAccount, updateAvatar } = useAuth();
    const { friends } = useFriends();

    const [profileImage, setProfileImage] = useState(null);
    const [isUploading, setIsUploading] = useState(false);

    const handleChooseProfilePicture = async () => {
        try {
            const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

            if (!permissionResult.granted){
                Alert.alert(
                    'Permission Required',
                    'Please allow SmartCalendar to access your photos to select a profile picture.'
                );
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1,1],
                quality: 0.8,
                base64: true,
            });

            if (!result.canceled && result.assets?.length > 0){
                const asset = result.assets[0];
                setProfileImage(asset.uri);

                if (asset.base64 && updateAvatar) {
                    try {
                        setIsUploading(true);
                        const mime = asset.mimeType || 'image/jpeg';
                        const dataUri = `data:${mime};base64,${asset.base64}`;
                        await updateAvatar(dataUri);
                    } catch (uploadError) {
                        Alert.alert(
                            'Upload Failed',
                            uploadError.message || 'Could not save profile picture to server.'
                        );
                    } finally {
                        setIsUploading(false);
                    }
                }
            }

        } catch (error) {
            Alert.alert(
                'Unable to Select Image',
                error.message || 'Please try again.'
            );
        }
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'Are you sure you want to delete your account? This action cannot be undone. All calendars, events, and other items owned by you will also be deleted.',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                    onPress: () => {
                        //nothing, the user stays on this screen
                    },
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (deleteAccount) {
                                await deleteAccount();
                            } else {
                                await signOut();
                            }
                        } catch (error) {
                            Alert.alert('Could Not Delete Account', error.message || 'Please try again.');
                        }
                    },
                },
            ],
            {
                cancelable: true,
            }
        );
    };

    return(
        <View style={styles.container}>

            <View style={styles.header}>
                {/* <Text style={styles.headerTitle}>Profile</Text> */}

                <Pressable
                    style={styles.addFriendsButton}
                    onPress={() =>
                        navigation.navigate('AddFriendsScreen')
                    }
                    accessibilityRole='button'
                    accessibilityLabel='Add Friends'
                    hitSlop={8}
                >
                    <Ionicons name="person-add-outline" size={28} color="#2978d0"/>
                </Pressable>
            </View>

            <Pressable
            style={styles.profilePicture}
            onPress={handleChooseProfilePicture}
            accessibilityRole='button'
            accessibilityLabel='Choose profile picture'
            accessibilityHint='Opens your photo library to select a new profile picture'
            >
                <Image
                    source={
                        profileImage
                        ? {uri: profileImage}
                        : user?.avatar_url
                        ? {uri: user.avatar_url}
                        : require('./default_profile_image.png')
                    }
                    style={styles.image}
                    resizeMode='cover'
                />

                {isUploading && (
                    <View style={styles.uploadingOverlay}>
                        <ActivityIndicator size="small" color="#fff" />
                    </View>
                )}

                {/* <View style={styles.cameraIcon}>
                    <Ionicons
                        name="camera"
                        size={20}
                        color="#fff"
                    />
                </View> */}
            </Pressable>

            <Text style={styles.nameText}>{user?.name}</Text>

            <Pressable
                style={styles.friendsButton}
                onPress={() => 
                    navigation.navigate('FriendsListScreen')
                }
                accessibilityRole="button"
                accessibilityLabel={`${friends.length} ${friends.length === 1 ? 'friend' : 'friends'}. View friends list`}
                accessibilityHint="Opens your list of friends"
                hitSlop={8}
            >
                <Ionicons
                    name='people-outline'
                    size={21}
                    color="#2978d0"
                />

                <Text style={styles.friendsCount}>{friends.length}</Text>

                <Text style={styles.friendsLabel}>
                    {friends.length === 1 ? 'Friend' : 'Friends'}
                </Text>

                <Ionicons name="chevron-forward" size={17} color="#888"/>
            </Pressable>

            <Text style={styles.detailText}>Username: @{user?.username}</Text>

            <Text style={styles.detailText}>Email: {user?.email}</Text>

            <View style={styles.line}/>

            <Pressable
                style={styles.button}
                onPress={() => navigation.navigate('EditProfileScreen')}
            >
                <Ionicons name={'person-outline'} size={35}/>
                <Text style={styles.buttonText}>Edit Profile</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable 
                style={styles.button}
                onPress={() => navigation.navigate('ProfileSettingsScreen')}
            >
                <Ionicons name={'settings-outline'} size={35}/>
                <Text style={styles.buttonText}>Settings</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable style={styles.button} onPress={signOut}>
                <Entypo name="log-out" size={35}/>
                <Text style={styles.buttonText}>Log Out</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable
                style={styles.deleteButton}
                onPress={handleDeleteAccount}
            >
                <Ionicons name={'trash-outline'} size={35} color={'red'}/>
                <Text style={styles.deleteButtonText}>Delete Account</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 10,
  },

  header: {
    flexDirection: 'row',
    alignContent: 'center',
    justifyContent: 'space-between',
    marginTop: 15,
    paddingHorizontal: 5,
  },

  addFriendsButton: {
    position: 'absolute',
    right: 0,
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: 23,
    backgroundColor: '#eaf3ff',
    alignItems: 'center',
    justifyContent: 'center'
  },

  profilePicture: {
    marginTop: 80,
    marginBottom: 15,
    overflow: 'hidden',
    width: 150,
    height: 150,
    borderRadius: 75,
    alignSelf: 'center',
    position: 'relative',
  },

  uploadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  image: {
    width: '100%',
    height:'100%',
  },

  cameraIcon: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#29778d0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },

  line: {
        height: 2,
        backgroundColor: 'grey',
        width: '100%',
    },

    button: {
        margin: 10,
        width: '100%',
        height: 50,
        alignItems: 'center',
        flexDirection: 'row',
    },

    buttonText: {
        fontSize: 25,
        marginLeft: 15,
    },

    deleteButton: {
        margin: 10,
        width: '100%',
        height: 50,
        alignItems: 'center',
        flexDirection: 'row'
    },

    deleteButtonText: {
        fontSize: 25,
        marginLeft: 15,
        color: 'red',
        textDecorationLine: 'underline',
        fontWeight: 'bold',
    },

    detailText: {
        marginLeft: 10,
        marginBottom: 5,
        fontSize: 20,
        color: '#969696'
    },

    nameText: {
        fontSize: 30,
        alignSelf: 'center',
        marginBottom: 15,
    },

    friendsButton: {
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#eaf3ff',
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 14,
        marginBottom: 15,
        gap: 7,
    },

    friendsCount: {
        fontSize: 16,
        fontWeight: '700',
        color: '#2978d0',
    },

    friendsLabel: {
        fontSize: 16,
        color: '#2987d0',
    }
});